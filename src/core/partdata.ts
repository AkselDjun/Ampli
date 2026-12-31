import type { LineType } from './types';
import { TYPES } from './norms';
import { pn } from './format';
import { nid } from './ids';
import { isWalls } from './walls';
import { partOwner } from './planpoints';
import type { Walls } from './walls';

export type PartScen = 'room' | 'add' | 'power' | 'panel' | 'move' | 'fault' | 'finish';
export type Sure = 'yes' | 'maybe' | 'no';
export type PartAct = 'keep' | 'off' | 'swap' | 'move' | 'new';
export type Metal = 'cu' | 'al';
export type PartPe = 'yes' | 'no' | 'jumper';
export type PartDevKind = 'in' | 'rcd' | 'mcb' | 'rcbo' | 'vr' | 'spd' | 'other';
export type PartPointKind = 's' | 'w' | 'l' | 'o';
export type PartTier = 'min' | 'opt' | 'max';
export type PartSym = 'rcd' | 'mcb' | 'off' | 'heat';

export interface PartRoom {
  id: string;
  name: string;
  on?: true;
}

export interface PartCable {
  metal?: Metal;
  sec?: number;
  pe?: PartPe;
  len?: number;
  ins?: number;
  zs?: number;
  bad?: true;
}

export interface PartApp {
  name: string;
  w: number;
  n: number;
  was?: true;
}

export interface PartMeas {
  ins?: number;
  zs?: number;
  ms?: number;
}

export interface PartFrom {
  line: string;
  pts?: Record<string, PartAct>;
}

export interface PartLine {
  id: string;
  name: string;
  type: LineType;
  zone: string;
  sure: Sure;
  act: Exclude<PartAct, 'move'>;
  cable: PartCable;
  len?: number;
  apps: PartApp[];
  three?: true;
  wet?: true;
  note?: string;
  meas?: PartMeas;
  auto?: true;
  from?: PartFrom;
}

export interface PartDevTo {
  kind?: 'mcb' | 'rcbo';
  In?: number;
  curve?: 'B' | 'C';
}

export interface PartDev {
  id: string;
  kind: PartDevKind;
  act: Exclude<PartAct, 'move'>;
  sure: Sure;
  In?: number;
  curve?: 'B' | 'C' | 'D';
  ma?: number;
  mod: number;
  line?: string;
  lines?: string[];
  name?: string;
  to?: PartDevTo;
  auto?: true;
}

export interface PartPoint {
  id: string;
  zone: string;
  k: PartPointKind;
  act: PartAct;
  sure: Sure;
  n: number;
  name?: string;
  line?: string;
  m?: number;
  photo?: string;
  x?: number;
  y?: number;
  tx?: number;
  ty?: number;
}

export interface PartPanel {
  type?: 'mod' | 'old' | 'fuse';
  box?: number;
  sure: Sure;
  swap?: true;
  to?: number;
  auto?: true;
}

export interface PartNet {
  supply: 1 | 3;
  alloc?: number;
  zs?: number;
  ko: number;
  metal?: Metal;
  sec?: number;
  sure: Sure;
  method: 'wall' | 'open';
  walls: Walls;
}

export interface PartNote {
  id: string;
  text: string;
}

export interface PartFault {
  sym?: PartSym;
  found?: string;
  fix?: string;
}

export interface Part {
  scen: PartScen;
  rooms: PartRoom[];
  lines: PartLine[];
  devs: PartDev[];
  points: PartPoint[];
  panel: PartPanel;
  net: PartNet;
  done?: Record<string, number>;
  todo?: PartNote[];
  adv?: PartNote[];
  tier?: PartTier;
  sum?: true;
  fault?: PartFault;
}

export const PART_MAX = { rooms: 30, lines: 60, devs: 100, points: 200, apps: 30, notes: 40, name: 60, text: 300, mods: 144, len: 300, w: 30000 } as const;
export const PART_KO = 0.4;
export const DEV_IN: readonly number[] = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100];
export const PART_SECS: Record<Metal, readonly number[]> = { cu: [1, 1.5, 2.5, 4, 6, 10, 16], al: [2, 2.5, 4, 6, 10, 16] };

const SCENS: readonly PartScen[] = ['room', 'add', 'power', 'panel', 'move', 'fault', 'finish'];
const SURES: readonly Sure[] = ['yes', 'maybe', 'no'];
const ACTS: readonly PartAct[] = ['keep', 'off', 'swap', 'move', 'new'];
const FIXED = ACTS.filter((a): a is Exclude<PartAct, 'move'> => a !== 'move');
const KINDS: readonly PartDevKind[] = ['in', 'rcd', 'mcb', 'rcbo', 'vr', 'spd', 'other'];
const POINTS: readonly PartPointKind[] = ['s', 'w', 'l', 'o'];
const METALS: readonly Metal[] = ['cu', 'al'];
const PES: readonly PartPe[] = ['yes', 'no', 'jumper'];

type Loose = Record<string, unknown>;

const obj = (v: unknown): Loose | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Loose) : null);
const pick = <T>(v: unknown, ok: readonly T[]): T | undefined => (ok.includes(v as T) ? (v as T) : undefined);
const text = (v: unknown, n: number): string => (typeof v === 'string' ? v.slice(0, n) : '');
const idOf = (v: unknown): string => (typeof v === 'string' && v ? v.slice(0, 64) : nid());

const num = (v: unknown, min: number, max: number): number | undefined => {
  if (typeof v !== 'number' && typeof v !== 'string') return undefined;
  const n = pn(v, NaN);
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
};

const clean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as T;

const list = <T extends { id: string }>(v: unknown, max: number, fn: (o: Loose) => T | null): T[] => {
  const out: T[] = [];
  const seen = new Set<string>();
  for (const x of Array.isArray(v) ? v : []) {
    const o = obj(x);
    const r = o && fn(o);
    if (!r || seen.has(r.id)) continue;
    seen.add(r.id);
    out.push(r);
    if (out.length >= max) break;
  }
  return out;
};

const normCable = (v: unknown): PartCable => {
  const o = obj(v) ?? {};
  const metal = pick(o.metal, METALS);
  const secs = metal ? PART_SECS[metal] : [...new Set([...PART_SECS.cu, ...PART_SECS.al])];
  return clean({
    metal,
    sec: pick(num(o.sec, 0, 100), secs),
    pe: pick(o.pe, PES),
    len: num(o.len, 0.1, PART_MAX.len),
    ins: num(o.ins, 0, 100000),
    zs: num(o.zs, 0.01, 1000),
    bad: o.bad === true ? true as const : undefined
  });
};

const normMeas = (v: unknown): PartMeas | undefined => {
  const o = obj(v);
  const m = o ? clean({ ins: num(o.ins, 0, 100000), zs: num(o.zs, 0.01, 1000), ms: num(o.ms, 0, 10000) }) : {};
  return Object.keys(m).length ? m : undefined;
};

const normFrom = (v: unknown): PartFrom | undefined => {
  const o = obj(v);
  if (!o || typeof o.line !== 'string' || !o.line) return undefined;
  const pts = Object.entries(obj(o.pts) ?? {}).flatMap(([id, a]): [string, PartAct][] => {
    const act = pick(a, ACTS);
    return act ? [[id.slice(0, 64), act]] : [];
  }).slice(0, PART_MAX.points);
  return { line: o.line.slice(0, 64), ...(pts.length ? { pts: Object.fromEntries(pts) } : {}) };
};

const normApps = (v: unknown): PartApp[] => (Array.isArray(v) ? v : []).slice(0, PART_MAX.apps).map(obj).filter((a): a is Loose => !!a).map(a => clean({
  name: text(a.name, PART_MAX.name),
  w: num(a.w, 0, PART_MAX.w) ?? 0,
  n: num(a.n, 1, 99) ?? 1,
  was: a.was === true ? true as const : undefined
})).map(a => ({ ...a, name: a.name ?? '' }));

const normNotes = (v: unknown): PartNote[] | undefined => {
  const out = list(v, PART_MAX.notes, o => (text(o.text, PART_MAX.text).trim() ? { id: idOf(o.id), text: text(o.text, PART_MAX.text) } : null));
  return out.length ? out : undefined;
};

export const DEV_MODS: Record<PartDevKind, number> = { in: 2, rcd: 2, mcb: 1, rcbo: 2, vr: 2, spd: 2, other: 1 };

const normTo = (v: unknown): PartDevTo | undefined => {
  const o = obj(v);
  if (!o) return undefined;
  const to = clean({ kind: pick(o.kind, ['mcb', 'rcbo'] as const), In: pick(num(o.In, 0, 1000), DEV_IN), curve: pick(o.curve, ['B', 'C'] as const) });
  return Object.keys(to).length ? to : undefined;
};

export function normPart(v: unknown): Part | undefined {
  const o = obj(v);
  const scen = o && pick(o.scen, SCENS);
  if (!o || !scen) return undefined;
  const lines = list<PartLine>(o.lines, PART_MAX.lines, l => ({
    ...clean({
      id: idOf(l.id),
      type: pick(l.type, Object.keys(TYPES) as LineType[]) ?? 'socket',
      sure: pick(l.sure, SURES) ?? 'no',
      act: pick(l.act, FIXED) ?? 'keep',
      cable: normCable(l.cable),
      len: num(l.len, 0.1, PART_MAX.len),
      apps: normApps(l.apps),
      three: l.three === true ? true as const : undefined,
      wet: l.wet === true ? true as const : undefined,
      note: text(l.note, PART_MAX.text),
      meas: normMeas(l.meas),
      auto: l.auto === true ? true as const : undefined,
      from: l.auto === true ? normFrom(l.from) : undefined
    }),
    name: text(l.name, PART_MAX.name),
    zone: text(l.zone, PART_MAX.name)
  }));
  const ids = new Set(lines.map(l => l.id));
  const own = (x: unknown): string | undefined => (typeof x === 'string' && ids.has(x) ? x : undefined);
  const taken = new Set<string>();
  const devs = list<PartDev>(o.devs, PART_MAX.devs, d => {
    const kind = pick(d.kind, KINDS) ?? 'other';
    const at = kind === 'mcb' || kind === 'rcbo' ? own(d.line) : undefined;
    const line = at && !taken.has(at) ? at : undefined;
    if (line) taken.add(line);
    const under = kind === 'rcd' && Array.isArray(d.lines) ? [...new Set(d.lines.map(own).filter((x): x is string => !!x))] : [];
    return clean({
      id: idOf(d.id),
      kind,
      act: pick(d.act, FIXED) ?? 'keep',
      sure: pick(d.sure, SURES) ?? 'no',
      In: pick(num(d.In, 0, 1000), DEV_IN),
      curve: pick(d.curve, ['B', 'C', 'D'] as const),
      ma: pick(num(d.ma, 0, 1000), [10, 30, 100, 300]),
      mod: Math.round(num(d.mod, 1, 12) ?? DEV_MODS[kind]),
      line,
      lines: under.length ? under : undefined,
      name: text(d.name, PART_MAX.name),
      to: normTo(d.to),
      auto: d.auto === true ? true as const : undefined
    });
  });
  const points = list<PartPoint>(o.points, PART_MAX.points, q => ({
    ...clean({
      id: idOf(q.id),
      k: pick(q.k, POINTS) ?? 's',
      act: pick(q.act, ACTS) ?? 'keep',
      sure: pick(q.sure, SURES) ?? 'no',
      n: Math.round(num(q.n, 1, 20) ?? 1),
      name: text(q.name, PART_MAX.name),
      line: own(q.line),
      m: num(q.m, 0, PART_MAX.len),
      photo: text(q.photo, 64),
      x: num(q.x, 0, 1000),
      y: num(q.y, 0, 1000),
      tx: num(q.tx, 0, 1000),
      ty: num(q.ty, 0, 1000)
    }),
    zone: text(q.zone, PART_MAX.name)
  }));
  const panel = obj(o.panel) ?? {};
  const net = obj(o.net) ?? {};
  const metal = pick(net.metal, METALS);
  const done = Object.entries(obj(o.done) ?? {}).filter((x): x is [string, number] => typeof x[1] === 'number' && Number.isFinite(x[1]) && x[1] > 0).slice(0, 300).map(([k, at]) => [k.slice(0, 120), at] as const);
  const fault = obj(o.fault);
  const said = fault ? clean({ sym: pick(fault.sym, ['rcd', 'mcb', 'off', 'heat'] as const), found: text(fault.found, PART_MAX.text), fix: text(fault.fix, PART_MAX.text) }) : {};
  return clean({
    scen,
    rooms: list<PartRoom>(o.rooms, PART_MAX.rooms, r => (text(r.name, PART_MAX.name).trim() ? clean({ id: idOf(r.id), name: text(r.name, PART_MAX.name).trim(), on: r.on === true ? true as const : undefined }) : null)),
    lines,
    devs,
    points,
    panel: clean({ type: pick(panel.type, ['mod', 'old', 'fuse'] as const), box: num(panel.box, 1, PART_MAX.mods), sure: pick(panel.sure, SURES) ?? 'no', swap: panel.swap === true ? true as const : undefined, to: num(panel.to, 1, PART_MAX.mods), auto: panel.auto === true ? true as const : undefined }),
    net: clean({
      supply: Number(net.supply) === 3 ? 3 as const : 1 as const,
      alloc: num(net.alloc, 1, 100),
      zs: num(net.zs, 0.05, 5),
      ko: num(net.ko, 0.3, 1) ?? PART_KO,
      metal,
      sec: pick(num(net.sec, 0, 100), metal ? PART_SECS[metal] : PART_SECS.cu),
      sure: pick(net.sure, SURES) ?? 'no',
      method: net.method === 'open' ? 'open' as const : 'wall' as const,
      walls: isWalls(net.walls) ? net.walls : 'brick'
    }),
    done: done.length ? Object.fromEntries(done) : undefined,
    todo: normNotes(o.todo),
    adv: normNotes(o.adv),
    tier: pick(o.tier, ['min', 'opt', 'max'] as const),
    sum: o.sum === true ? true as const : undefined,
    fault: Object.keys(said).length ? said : undefined
  });
}

export function planOwner(p: Part | undefined, line: (id: unknown) => string | undefined): (id: unknown) => string | undefined {
  if (!p) return line;
  const own = new Set(p.points.flatMap(q => [partOwner(q.id), partOwner(q.id, true)]));
  return id => (typeof id === 'string' && own.has(id) ? id : line(id));
}

export const newPart = (scen: PartScen): Part => normPart({ scen }) as Part;
