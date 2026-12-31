import type { Part, PartLine, PartTier } from './partdata';
import { DEV_MODS, normPart } from './partdata';
import { breakerOf, checkPart, devOf, fitIn, inputOf, isTouched, lineName, needsOf, panelAfter } from './partcheck';
import { giveBack, settle, partHints, swapBox, swapDev, swapLine } from './parthints';
import type { PartHint } from './parthints';
import { partRuns } from './partcost';
import { devName } from './partpanel';
import { vrRating } from './calc';
import { nid } from './ids';

export interface TierInfo {
  id: PartTier;
  title: string;
  hint: string;
}

export const PART_TIERS: readonly TierInfo[] = [
  { id: 'min', title: 'Минимум', hint: 'Только убрать нарушения, старый кабель остаётся' },
  { id: 'opt', title: 'Оптимально', hint: 'Заменить старый кабель там, где уже работаем' },
  { id: 'max', title: 'С запасом', hint: 'Ещё защита всех линий, реле напряжения, УЗИП и место в щитке' }
];

const RESERVE = 0.2;

export function untier(tiered: Part): Part {
  const p = giveBack(tiered);
  const { tier: _tier, ...rest } = p;
  void _tier;
  const strip = <T extends { auto?: true }>(x: T): T => {
    const next = { ...x };
    delete next.auto;
    return next;
  };
  const mine = ({ from: _from, ...l }: PartLine): PartLine => {
    void _from;
    return strip(l);
  };
  const panel = strip(p.panel);
  if (p.panel.auto) {
    delete panel.swap;
    delete panel.to;
  }
  return {
    ...rest,
    lines: p.lines.map(l => (!l.auto ? l : l.act === 'new' ? mine(l) : { ...mine(l), act: 'keep' as const })),
    devs: p.devs.filter(d => !(d.auto && d.act === 'new')).map(d => {
      if (!d.auto) return d;
      const next = { ...strip(d), act: 'keep' as const };
      delete next.to;
      return next;
    }),
    panel
  };
}

export interface TierChange {
  line?: string;
  name: string;
}

export function tierChanges(p: Part): TierChange[] {
  const lines = p.lines.filter(l => l.auto || p.devs.some(d => d.auto && d.line === l.id));
  const alone = p.devs.filter(d => d.auto && !p.lines.some(l => l.id === d.line));
  return [
    ...lines.map(l => ({ line: l.id, name: l.name.trim() || 'Линия' })),
    ...alone.map(d => ({ name: devName({ ...d, ...d.to }) })),
    ...(p.panel.auto ? [{ name: 'Корпус щитка' }] : [])
  ];
}

const scopeOf = (p: Part): ((l: PartLine) => boolean) => {
  const on = new Set(p.rooms.filter(r => r.on).map(r => r.name.trim().toLowerCase()));
  return l => p.scen === 'panel' || isTouched(p, l) || on.has(l.zone.trim().toLowerCase());
};

const worn = (l: PartLine): boolean => l.act === 'keep' && l.sure !== 'no' && (l.cable.metal === 'al' || l.cable.pe === 'no' || l.cable.pe === 'jumper' || !!l.cable.bad);

const GUARDS = new Set(['pe', 'rcd', 'plug']);
const guards = (h: PartHint): boolean => GUARDS.has(h.id.split(':')[1]);

function careful(p: Part, scope: (l: PartLine) => boolean): Part {
  let q = p;
  for (const l of p.lines) {
    if (l.act !== 'keep' || !scope(l)) continue;
    const d = devOf(q, l);
    const In = breakerOf(q, l).In;
    const fit = fitIn(l);
    if (d && fit !== undefined && (In === undefined || In > fit)) q = swapDev(d.id, { In: fit })(q, true);
  }
  return q;
}

export function applyTier(p: Part, tier: PartTier): Part {
  let q = untier(p);
  const scope = scopeOf(q);
  const inScope = new Set(q.lines.filter(scope).map(l => l.id));
  if (tier !== 'min') {
    if (q.scen !== 'panel') for (const l of q.lines) if (inScope.has(l.id) && worn(l)) q = swapLine(l.id)(q, true);
    q = careful(q, l => inScope.has(l.id));
  }
  q = settle(q, h => h.k === 'bad' || (guards(h) && (tier === 'max' || (tier === 'opt' && !!h.line && inScope.has(h.line)))), true);
  if (tier === 'max') {
    const k = q.net.supply === 3 ? 3 : 1;
    const In = vrRating(inputOf(q) ?? 0) ?? undefined;
    const has = (kind: 'vr' | 'spd'): boolean => q.devs.some(d => d.kind === kind && d.act !== 'off');
    if (!has('vr')) q = { ...q, devs: [...q.devs, { id: nid(), kind: 'vr', act: 'new', sure: 'yes', mod: DEV_MODS.vr * k, auto: true, ...(In ? { In } : {}) }] };
    if (!has('spd')) q = { ...q, devs: [...q.devs, { id: nid(), kind: 'spd', act: 'new', sure: 'yes', mod: k === 3 ? 4 : 2, auto: true }] };
    const a = panelAfter(q);
    if (!q.panel.swap && a.box !== undefined && (a.free ?? 0) / a.box < RESERVE) q = swapBox(q, true);
  }
  return { ...q, tier };
}

export interface TierView extends TierInfo {
  part: Part;
  total: number;
  fresh: string[];
  old: string[];
  noPe: string[];
  free?: number;
  box?: number;
  swap: boolean;
  chase: number;
  left: string[];
  needs: number;
  same?: PartTier;
}

const plan = (p: Part): string => JSON.stringify([p.lines, p.devs, p.panel], (k, v: unknown) => (k === 'auto' ? undefined : v));
const known = (l: PartLine): boolean => l.act === 'keep' && l.sure !== 'no';

export function compareTiers(p: Part, price: (q: Part) => number): TierView[] {
  const out: TierView[] = [];
  for (const t of PART_TIERS) {
    const part = applyTier(p, t.id);
    const a = panelAfter(part);
    const twin = out.find(x => plan(x.part) === plan(part));
    out.push({
      ...t,
      part,
      total: price(part),
      fresh: part.lines.filter(l => l.act === 'new' || l.act === 'swap').map(lineName),
      old: part.lines.filter(l => known(l) && l.cable.metal === 'al').map(lineName),
      noPe: part.lines.filter(l => known(l) && l.cable.pe === 'no').map(lineName),
      free: a.free,
      box: a.box,
      swap: a.swap,
      chase: part.net.method === 'wall' ? partRuns(part).reduce((s, r) => s + Math.ceil(r.m), 0) : 0,
      left: partHints(part).filter(h => h.k === 'bad').map(h => h.where + ': ' + h.title.toLowerCase()),
      needs: needsOf(part, checkPart(part)).length,
      ...(twin ? { same: twin.id } : {})
    });
  }
  return out;
}

const SKIP = new Set(['id', 'auto', 'from']);
const plain = (p: Part): string => {
  const at = new Map(p.lines.map((l, i) => [l.id, i]));
  const no = (v: unknown): unknown => (typeof v === 'string' ? at.get(v) : v);
  return JSON.stringify(normPart(p), (k, v: unknown) => (SKIP.has(k) ? undefined : k === 'line' ? no(v) : k === 'lines' && Array.isArray(v) && typeof v[0] === 'string' ? v.map(no) : v));
};

export const isStale = (p: Part): boolean => !!p.tier && plain(applyTier(p, p.tier)) !== plain(p);
