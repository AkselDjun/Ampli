import type { Part, PartDevTo, PartLine } from './partdata';
import { DEV_IN, PART_MAX } from './partdata';
import type { PartRow } from './partcheck';
import { ampOf, breakerOf, checkInput, checkLine, checkPanel, devOf, fitIn, inputDev, inputLoad, lineAmps, lineName, newResult, panelAfter } from './partcheck';
import { ALL_STEPS, STD, TRIP_MULT, isHeat, isStove } from './norms';
import { fs, plural } from './format';
import { nid } from './ids';

export interface PartFix {
  label: string;
  run: (p: Part, auto?: boolean) => Part;
}

export interface PartHint extends Omit<PartRow, 'k'> {
  k: 'bad' | 'adv';
  line?: string;
  where: string;
  fix?: PartFix;
}

const mark = (on: boolean | undefined): { auto?: true } => (on ? { auto: true } : {});

export const swapLine = (id: string) => (p: Part, auto = false): Part => ({ ...p, lines: p.lines.map(l => (l.id === id && l.act === 'keep' ? { ...l, act: 'swap' as const, ...mark(auto) } : l)) });

export const swapDev = (id: string, to: PartDevTo) => (p: Part, auto = false): Part => ({
  ...p,
  devs: p.devs.map(d => {
    if (d.id !== id) return d;
    const was = d.act === 'keep' || d.act === 'off';
    return { ...d, act: was ? 'swap' as const : d.act, to: { ...d.to, ...to }, ...(d.auto || (was && d.act === 'keep' && auto) ? { auto: true as const } : {}) };
  })
});

const NEW_LINE = 'Новая линия';
const ID_MAX = 64;
const EXTRAS = ['m', 'photo', 'x', 'y', 'tx', 'ty'] as const;

function nextId(from: string, taken: ReadonlySet<string>): string {
  for (let i = 1; from.length < ID_MAX - 4; i++) if (!taken.has(from + '~' + i)) return from + '~' + i;
  return nid();
}

const asMade = (p: Part, l: PartLine, src: PartLine): boolean => {
  const { id: _id, name, type, zone, sure, act, cable, apps, wet: _wet, auto: _auto, from, ...more } = l;
  void [_id, _wet, _auto];
  const own = p.points.filter(q => q.line === l.id);
  return act === 'new' && type === 'power' && zone === src.zone && sure === 'no' && apps.length === 1 && name === (apps[0].name || NEW_LINE)
    && !Object.keys(cable).length && !Object.keys(more).length
    && !p.devs.some(d => d.line === l.id || d.lines?.includes(l.id))
    && own.every(q => q.act === 'new' && (!!from?.pts?.[q.id] || (q.id === l.id && q.n === 1 && q.name === apps[0].name && EXTRAS.every(k => q[k] === undefined))));
};

export function giveBack(p: Part): Part {
  let q = p;
  for (const l of p.lines) {
    const { from } = l;
    const src = from && q.lines.find(x => x.id === from.line);
    if (!l.auto || !src || !asMade(q, l, src)) continue;
    q = {
      ...q,
      lines: q.lines.filter(x => x.id !== l.id).map(x => (x === src ? { ...x, apps: [...x.apps, ...l.apps] } : x)),
      points: q.points.flatMap(x => {
        if (x.line !== l.id) return [x];
        const act = from.pts?.[x.id];
        return act ? [{ ...x, act, line: src.id }] : [];
      })
    };
  }
  return q;
}

export function ownLine(p: Part, id: string, names: readonly string[], auto = false): Part {
  const old = p.lines.find(l => l.id === id);
  if (!old) return p;
  const going = old.apps.filter(a => !a.was && names.includes(a.name));
  if (!going.length || p.lines.length + going.length > PART_MAX.lines) return p;
  const taken = new Set(p.lines.map(l => l.id));
  const next = (): string => {
    const id = auto ? nextId(old.id, taken) : nid();
    taken.add(id);
    return id;
  };
  const made = going.map((a): PartLine => ({ id: next(), name: a.name || NEW_LINE, type: 'power', zone: old.zone, sure: 'no', act: 'new', cable: {}, apps: [a], ...(old.wet ? { wet: true as const } : {}) }));
  const at = new Map(going.map((a, i) => [a.name, made[i].id]));
  const free = new Set(p.points.filter(q => q.line === id && q.k === 'o' && q.name && at.has(q.name)).map(q => q.id));
  if (auto) for (const l of made) {
    const pts = p.points.filter(q => free.has(q.id) && at.get(q.name as string) === l.id).map(q => [q.id, q.act] as const);
    Object.assign(l, { auto: true, from: { line: id, ...(pts.length ? { pts: Object.fromEntries(pts) } : {}) } });
  }
  const lost = going.filter(a => !p.points.some(q => free.has(q.id) && q.name === a.name));
  return {
    ...p,
    lines: [...p.lines.map(l => (l.id === id ? { ...l, apps: l.apps.filter(a => !going.includes(a)) } : l)), ...made],
    points: [
      ...p.points.map(q => (free.has(q.id) ? { ...q, act: 'new' as const, line: at.get(q.name as string) as string } : q)),
      ...lost.map(a => ({ id: auto ? at.get(a.name) as string : nid(), zone: old.zone, k: 'o' as const, act: 'new' as const, sure: 'yes' as const, n: 1, name: a.name, line: at.get(a.name) as string }))
    ].slice(0, PART_MAX.points)
  };
}

const swapFix = (l: PartLine): PartFix => ({ label: 'Заменить линию', run: swapLine(l.id) });

function rcboFix(p: Part, l: PartLine): PartFix | undefined {
  const d = devOf(p, l);
  if (!d) return undefined;
  const fit = fitIn(l);
  const now = breakerOf(p, l).In;
  const In = fit === undefined ? undefined : now === undefined ? fit : Math.min(now, fit);
  if (In === undefined) return swapFix(l);
  const curve = l.type === 'light' ? 'B' : 'C';
  return { label: 'Поставить дифавтомат ' + curve + In, run: swapDev(d.id, { kind: 'rcbo', In }) };
}

function ampFix(p: Part, l: PartLine): PartFix {
  const d = devOf(p, l);
  const In = fitIn(l);
  if (!d || In === undefined) return swapFix(l);
  return { label: 'Поставить ' + (l.type === 'light' ? 'B' : 'C') + In, run: swapDev(d.id, { In }) };
}

function kzFix(p: Part, l: PartLine): PartFix {
  const d = devOf(p, l);
  const b = breakerOf(p, l);
  const zs = l.cable.zs;
  if (!d || zs === undefined || b.In === undefined) return swapFix(l);
  const ik = 230 / zs;
  const need = lineAmps(p, l).lo;
  const top = Math.min(b.In, fitIn(l) ?? b.In);
  for (const In of [...STD].reverse()) {
    if (In > top || In < need) continue;
    for (const curve of ['C', 'B'] as const) if (TRIP_MULT[curve] * In <= ik) return { label: 'Поставить ' + curve + In, run: swapDev(d.id, { In, curve }) };
  }
  return swapFix(l);
}

function fixOf(p: Part, l: PartLine, r: PartRow): PartFix | undefined {
  if (l.act !== 'keep') return undefined;
  const d = devOf(p, l);
  const fresh = l.apps.filter(a => !a.was);
  const own = (names: string[]): PartFix => ({ label: 'Проложить свою линию', run: (q, auto) => ownLine(q, l.id, names, auto) });
  switch (r.id) {
    case 'amp': return ampFix(p, l);
    case 'plug': return ampFix(p, l);
    case 'kz': return kzFix(p, l);
    case 'own': return own(fresh.filter(a => isHeat(a.name) || isStove(a.name)).map(a => a.name));
    case 'load': return fresh.length ? own(fresh.map(a => a.name)) : swapFix(l);
    case 'rcd': return rcboFix(p, l);
    case 'pe': return l.cable.pe === 'jumper' ? swapFix(l) : r.title === 'Нет ни заземления, ни УЗО' ? rcboFix(p, l) : undefined;
    case 'cut': return d ? { label: 'Оставить автомат', run: q => ({ ...q, devs: q.devs.map(x => (x.id === d.id ? { ...x, act: 'keep' as const } : x)) }) } : undefined;
    case 'state': case 'ins': case 'drop': case 'al': return r.k === 'bad' ? swapFix(l) : undefined;
    default: return undefined;
  }
}

const toHint = (r: PartRow, id: string, where: string, fix?: PartFix, line?: string): PartHint => ({ ...r, id, k: r.k as 'bad' | 'adv', where, ...(line ? { line } : {}), ...(fix ? { fix } : {}) });

export const lineHints = (p: Part, l: PartLine, at?: number): PartHint[] => checkLine(p, l, at).rows
  .filter(r => r.k === 'bad' || r.k === 'adv')
  .map(r => toHint(r, l.id + ':' + r.id, lineName(l), fixOf(p, l, r), l.id))
  .filter(h => h.k === 'bad' || h.fix);

export const swapBox = (p: Part, auto = false): Part => {
  const { to: _to, ...panel } = p.panel;
  void _to;
  return { ...p, panel: { ...panel, swap: true, ...mark(auto) } };
};

const boxFix = (p: Part): PartFix => {
  const n = panelAfter(swapBox(p)).box as number;
  return { label: 'Заменить на ' + n + ' ' + plural(n, ['модуль', 'модуля', 'модулей']), run: swapBox };
};

function inputFix(p: Part): PartFix | undefined {
  const d = inputDev(p);
  const { net } = p;
  const top = net.metal && net.sec && net.sure !== 'no' ? ampOf(net.metal, net.sec, net.supply === 3) : undefined;
  const In = top === undefined ? undefined : ALL_STEPS.filter(x => x <= top && DEV_IN.includes(x)).pop();
  const load = inputLoad(p).lo / (net.supply === 3 ? Math.sqrt(3) * 400 : 230);
  return d && In !== undefined && In >= load ? { label: 'Поставить вводной ' + In + ' А', run: swapDev(d.id, { In }) } : undefined;
}

function rcdFix(p: Part, id: string): PartFix | undefined {
  const d = p.devs.find(x => x.id === id);
  if (!d) return undefined;
  const top = Math.max(0, ...p.lines.filter(l => d.lines?.includes(l.id) && l.act !== 'off').map(l => breakerOf(p, l).In ?? 0));
  const In = DEV_IN.find(x => x >= Math.max(top, 25));
  return In ? { label: 'Поставить УЗО ' + In + ' А', run: swapDev(id, { In }) } : undefined;
}

export const boardHints = (p: Part): PartHint[] => [
  ...checkInput(p).filter(r => r.k === 'bad').map(r => toHint(r, 'input:' + r.id, 'Ввод', r.id === 'incab' ? inputFix(p) : undefined)),
  ...checkPanel(p).filter(r => r.k === 'bad').map(r => toHint(r, 'panel:' + r.id, 'Щиток', r.id === 'mods' || r.id === 'type' ? boxFix(p) : r.id.startsWith('rcd:') ? rcdFix(p, r.id.slice(4)) : undefined))
];

export function partHints(p: Part, at?: number): PartHint[] {
  const all = [...p.lines.flatMap(l => lineHints(p, l, at)), ...boardHints(p)];
  return [...all.filter(h => h.k === 'bad'), ...all.filter(h => h.k === 'adv')];
}

const ROUNDS = 8;

export function settle(p: Part, take: (h: PartHint) => boolean, auto = false): Part {
  let q = p;
  for (const { id } of p.lines) {
    const seen = new Set<string>();
    for (let i = 0; i < ROUNDS; i++) {
      const l = q.lines.find(x => x.id === id);
      const h = l && lineHints(q, l).find(x => x.fix && take(x) && !seen.has(x.id));
      if (!h?.fix) break;
      seen.add(h.id);
      q = h.fix.run(q, auto);
    }
  }
  const seen = new Set<string>();
  for (let i = 0; i < ROUNDS + p.devs.length; i++) {
    const h = boardHints(q).find(x => x.fix && take(x) && !seen.has(x.id));
    if (!h?.fix) break;
    seen.add(h.id);
    q = h.fix.run(q, auto);
  }
  return q;
}

export const fixAll = (p: Part): Part => settle(p, h => h.k === 'bad');

export const newLineText = (p: Part, l: PartLine): string => {
  const r = newResult(p, l);
  return r.In && r.S ? (r.three ? 5 : 3) + '×' + fs(r.S) + ' мм², ' + r.curve + r.In : '';
};

