import { keepId, nid } from './ids';
import { pn } from './format';

export type PlanMark = 's' | 'w' | 'l' | 'o';

export interface PlanPoint {
  id: string;
  k: PlanMark;
  line: string;
  x: number;
  y: number;
  h?: number;
  n?: number;
  t?: string;
}

export interface PlanPanel {
  board: string;
  x: number;
  y: number;
  h?: number;
}

export interface PlanBox {
  line: string;
  x: number;
  y: number;
}

export interface PlanRoom {
  id: string;
  name: string;
  at: number[];
  sz?: number[];
  area?: number;
  ceil?: number;
  rail?: number;
  f?: FloorKind;
  c?: WallKind;
}

export const FLOORS = ['oak', 'walnut', 'ash', 'tile', 'slate', 'marble'] as const;
export const WALLS = ['white', 'cream', 'grey', 'sage', 'blue', 'tiles'] as const;
export type FloorKind = (typeof FLOORS)[number];
export type WallKind = (typeof WALLS)[number];

export const ITEMS = [
  'bed', 'cot', 'night', 'wardrobe', 'dresser', 'sofa', 'chair', 'seat', 'tv', 'coffee', 'table', 'desk', 'shelf',
  'kit', 'sink', 'stove', 'fridge', 'washer', 'bath', 'shower', 'toilet', 'basin', 'shoe', 'rug', 'plant', 'rad', 'vent', 'post'
] as const;
export type ItemKind = (typeof ITEMS)[number];

export interface PlanItem {
  id: string;
  k: ItemKind;
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  a?: number;
}

export type Swing = 0 | 1 | 2 | 3 | 4;

export type GapKind = 'door' | 'win';

export interface PlanGap {
  id: string;
  k: GapKind;
  x: number;
  y: number;
  w: number;
  v?: true;
  a?: number;
  h?: number;
  b?: number;
  o?: Swing;
}

export interface PlanLevel {
  id: string;
  name: string;
  img?: string;
  ratio: number;
  cal?: [number, number, number, number, number];
  ceil: number;
  panels: PlanPanel[];
  riser?: [number, number];
  pts: PlanPoint[];
  boxes: PlanBox[];
  rooms?: PlanRoom[];
  gaps?: PlanGap[];
  out?: number;
  ceilOk?: true;
  north?: number;
  items?: PlanItem[];
}

export type CableWay = 'ceil' | 'wall' | 'floor';

export interface SitePlan {
  levels: PlanLevel[];
  way?: 'wall' | 'floor';
  ways?: Record<string, CableWay>;
  loops?: string[];
  quiet?: string[];
}

export interface PlanRun {
  far: number;
  br: number[];
  s: number;
  w: number;
  l: number;
  o: number;
  ch?: number;
  box?: true;
}

export const partOwner = (id: string, to = false): string => (to ? id + '>' : id);

export const PLAN_GRID = 1000;
export const PLAN_LEVELS = 4;
export const PLAN_POINTS = 200;
export const PLAN_LINE_POINTS = 60;
export const PLAN_GANG = 5;
export const PLAN_LAMPS = 50;
export const PLAN_T_MAX = 40;
export const PLAN_ROOMS = 40;
export const PLAN_GAPS = 80;
export const PLAN_ITEMS = 160;
export const ITEM_MIN = 10;
export const ITEM_MAX = 6000;
export const OUT_MIN = 80;
export const OUT_MAX = 1000;
export const RAIL_MIN = 600;
export const RAIL_MAX = 1800;
export const AREA_MAX = 1000;
export const ROOM_CORNERS = 24;
export const CEIL_DEF = 2700;
export const CEIL_MIN = 2000;
export const CEIL_MAX = 6000;
export const HOLE_MIN = 300;
const MARKS: readonly PlanMark[] = ['s', 'w', 'l', 'o'];
const PIECE_MAX = 200;
const COUNT_MAX = 999;

export const gangMax = (k: PlanMark): number => (k === 'l' ? PLAN_LAMPS : PLAN_GANG);

type Raw = Record<string, unknown>;
type Find = (id: unknown) => string | undefined;

const raw = (v: unknown): Raw | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : null);
const rows = (v: unknown, max: number): Raw[] => (Array.isArray(v) ? v.slice(0, max).map(raw).filter((x): x is Raw => !!x) : []);
const between = (v: unknown, lo: number, hi: number, d: number): number => {
  const x = typeof v === 'number' || typeof v === 'string' ? pn(v, NaN) : NaN;
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d;
};
const tenth = (v: number): number => Math.round(v * 10) / 10;

export function normRun(v: unknown): PlanRun | undefined {
  const o = raw(v);
  if (!o || !Number.isFinite(pn(o.far, NaN))) return undefined;
  const n = (x: unknown): number => Math.round(between(x, 0, COUNT_MAX, 0));
  return {
    far: tenth(between(o.far, 0, PIECE_MAX * 2, 0)),
    br: (Array.isArray(o.br) ? o.br : []).slice(0, PLAN_LINE_POINTS).map(x => tenth(between(x, 0, PIECE_MAX, 0))),
    s: n(o.s), w: n(o.w), l: n(o.l), o: n(o.o),
    ...(Number.isFinite(pn(o.ch, NaN)) ? { ch: tenth(between(o.ch, 0, PIECE_MAX * PLAN_LINE_POINTS, 0)) } : {}),
    ...(o.box === true ? { box: true as const } : {})
  };
}

export const isSquare = (at: number[]): boolean =>
  at.length >= 8 && at.length <= ROOM_CORNERS * 2 && at.length % 4 === 0 &&
  at.every((v, i) => i % 2 === 1 || (v === at[(i + 2) % at.length]) !== (at[i + 1] === at[(i + 3) % at.length]));

export function isSimple(at: number[]): boolean {
  const n = at.length / 2;
  if (at.length % 2 || n < 3 || n > ROOM_CORNERS) return false;
  const spot = (k: number): [number, number] => [at[(k % n) * 2], at[(k % n) * 2 + 1]];
  const side = (a: number, b: number, c: number): number => {
    const [[ax, ay], [bx, by], [cx, cy]] = [spot(a), spot(b), spot(c)];
    return Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
  };
  const on = (a: number, b: number, c: number): boolean => {
    const [[ax, ay], [bx, by], [cx, cy]] = [spot(a), spot(b), spot(c)];
    return side(a, b, c) === 0 && Math.min(ax, bx) <= cx && cx <= Math.max(ax, bx) && Math.min(ay, by) <= cy && cy <= Math.max(ay, by);
  };
  for (let i = 0; i < n; i++) {
    if (on(i, i + 1, i + 2) || on(i + 1, i + 2, i)) return false;
    for (let k = i + 2; k < n; k++) {
      if ((k + 1) % n === i) continue;
      if (side(i, i + 1, k) !== side(i, i + 1, k + 1) && side(k, k + 1, i) !== side(k, k + 1, i + 1)) return false;
      if (on(i, i + 1, k) || on(i, i + 1, k + 1) || on(k, k + 1, i) || on(k, k + 1, i + 1)) return false;
    }
  }
  return true;
}

const tall = (g: Raw): { h?: number; b?: number } => ({
  ...(typeof g.h === 'number' && Number.isFinite(g.h) ? { h: Math.round(between(g.h, HOLE_MIN, CEIL_MAX, 0)) } : {}),
  ...(g.k === 'win' && typeof g.b === 'number' && Number.isFinite(g.b) ? { b: Math.round(between(g.b, 0, CEIL_MAX, 0)) } : {})
});

const known = <T extends string>(all: readonly T[], v: unknown): T | undefined => all.find(x => x === v);
const num = (v: unknown, lo: number, hi: number, fit: (x: number) => number = Math.round): number | undefined =>
  (typeof v === 'number' && Number.isFinite(v) ? fit(between(v, lo, hi, lo)) : undefined);
const some = <K extends string, T>(k: K, v: T | undefined): Partial<Record<K, T>> => (v === undefined ? {} : { [k]: v } as Record<K, T>);
export const turned = (v: number): number => ((Math.round(v * 10) / 10) % 360 + 360) % 360;

const roomMore = (r: Raw, sides: number): Partial<PlanRoom> => {
  const sz = Array.isArray(r.sz) && r.sz.length === sides ? r.sz.map(v => num(v, 0, 200000) ?? 0) : [];
  return {
    ...(sz.some(Boolean) ? { sz } : {}),
    ...some('area', num(r.area, 0.1, AREA_MAX, v => Math.round(v * 100) / 100)),
    ...some('ceil', num(r.ceil, CEIL_MIN, CEIL_MAX)),
    ...some('rail', num(r.rail, RAIL_MIN, RAIL_MAX)),
    ...some('f', known(FLOORS, r.f)),
    ...some('c', known(WALLS, r.c))
  };
};

const slope = (v: unknown): { a?: number } => (typeof v === 'number' && Math.abs(v) < 90 && tenth(v) ? { a: tenth(v) } : {});

const swingOf = (v: unknown): Swing | undefined => ([0, 1, 2, 3, 4] as const).find(x => x === v);

function normLevel(o: Raw, line: Find, i: number): PlanLevel {
  const ratio = between(o.ratio, 0.2, 5, 0.75);
  const at = (p: Raw): { x: number; y: number } => ({ x: tenth(between(p.x, 0, PLAN_GRID, 0)), y: tenth(between(p.y, 0, PLAN_GRID * ratio, 0)) });
  const h = (p: Raw): { h?: number } => (p.h === undefined || p.h === null ? {} : { h: Math.round(between(p.h, 0, CEIL_MAX, 0)) });
  const cal = Array.isArray(o.cal) && o.cal.length === 5 && o.cal.every(x => typeof x === 'number' && Number.isFinite(x)) ? (o.cal as number[]) : null;
  const riser = Array.isArray(o.riser) && o.riser.length === 2 ? at({ x: o.riser[0], y: o.riser[1] }) : null;
  const seen = new Set<string>();
  const once = (id: string): boolean => !seen.has(id) && !!seen.add(id);
  const ids = new Set<string>();
  const own = (v: unknown): string => {
    let id = keepId(typeof v === 'string' ? v.slice(0, 64) : undefined);
    if (ids.has(id)) id = nid();
    ids.add(id);
    return id;
  };
  const rooms = rows(o.rooms, PLAN_ROOMS).flatMap((r): PlanRoom[] => {
    const all = (Array.isArray(r.at) ? r.at : []).map((v, k) => tenth(between(v, 0, k % 2 ? PLAN_GRID * ratio : PLAN_GRID, 0)));
    return isSquare(all) || isSimple(all) ? [{ id: own(r.id), name: typeof r.name === 'string' ? r.name.slice(0, PLAN_T_MAX) : '', at: all, ...roomMore(r, all.length / 2) }] : [];
  });
  const gaps = rows(o.gaps, PLAN_GAPS).flatMap((g): PlanGap[] => {
    const w = tenth(between(g.w, 0, PLAN_GRID * Math.max(1, ratio), 0));
    return w && (g.k === 'door' || g.k === 'win') ? [{ id: own(g.id), k: g.k, ...at(g), w, ...(g.v === true ? { v: true as const } : slope(g.a)), ...tall(g), ...(g.k === 'door' ? some('o', swingOf(g.o)) : {}) }] : [];
  });
  const items = rows(o.items, PLAN_ITEMS).flatMap((q): PlanItem[] => {
    const k = known(ITEMS, q.k);
    const [w, d, tallness] = [q.w, q.d, q.h].map(v => num(v, ITEM_MIN, ITEM_MAX));
    const a = num(q.a, -3600, 3600, turned);
    return k && w && d && tallness ? [{ id: own(q.id), k, ...at(q), w, d, h: tallness, ...(a ? { a } : {}) }] : [];
  });
  return {
    id: keepId(typeof o.id === 'string' ? o.id.slice(0, 64) : undefined),
    name: typeof o.name === 'string' && o.name.trim() ? o.name.slice(0, PLAN_T_MAX) : 'План ' + (i + 1),
    ...(typeof o.img === 'string' && o.img ? { img: o.img.slice(0, 64) } : {}),
    ratio,
    ...(cal ? { cal: [...cal.slice(0, 4).map(x => between(x, 0, PLAN_GRID * 5, 0)), between(cal[4], 0, 200000, 0)] as PlanLevel['cal'] } : {}),
    ceil: Math.round(between(o.ceil, CEIL_MIN, CEIL_MAX, CEIL_DEF)),
    panels: rows(o.panels, 20).flatMap(p => {
      const board = p.board === '' ? '' : line(p.board);
      return board !== undefined && once('p' + board) ? [{ board, ...at(p), ...h(p) }] : [];
    }),
    ...(riser ? { riser: [riser.x, riser.y] as [number, number] } : {}),
    pts: rows(o.pts, PLAN_POINTS).flatMap(p => {
      const l = line(p.line);
      if (!l || !MARKS.includes(p.k as PlanMark)) return [];
      const id = own(p.id);
      const n = Math.round(between(p.n, 1, gangMax(p.k as PlanMark), 1));
      const t = typeof p.t === 'string' ? p.t.slice(0, PLAN_T_MAX) : '';
      return [{ id, k: p.k as PlanMark, line: l, ...at(p), ...h(p), ...(n > 1 ? { n } : {}), ...(t.trim() ? { t } : {}) }];
    }),
    boxes: rows(o.boxes, PLAN_POINTS).flatMap(b => {
      const l = line(b.line);
      return l && once('b' + l) ? [{ line: l, ...at(b) }] : [];
    }),
    ...(rooms.length ? { rooms } : {}),
    ...(gaps.length ? { gaps } : {}),
    ...some('out', num(o.out, OUT_MIN, OUT_MAX)),
    ...(o.ceilOk === true ? { ceilOk: true as const } : {}),
    ...some('north', num(o.north, -3600, 3600, turned)),
    ...(items.length ? { items } : {})
  };
}

export function normPlan(v: unknown, line: Find): SitePlan | undefined {
  const o = raw(v);
  const levels = rows(o?.levels, PLAN_LEVELS).map((x, i) => normLevel(x, line, i));
  const loops = [...new Set((Array.isArray(o?.loops) ? o.loops : []).flatMap(id => line(id) ?? []))];
  const ways = Object.fromEntries(Object.entries(raw(o?.ways) ?? {}).flatMap(([k, w]): [string, CableWay][] => {
    const id = line(k);
    return id && (w === 'ceil' || w === 'wall' || w === 'floor') ? [[id, w]] : [];
  }));
  return o && levels.length ? { levels, ...(o.way === 'floor' || o.way === 'wall' ? { way: o.way } : {}), ...(Object.keys(ways).length ? { ways } : {}), ...(loops.length ? { loops } : {}) } : undefined;
}

export const planImages = (p: { plan?: SitePlan }): string[] => (p.plan?.levels ?? []).flatMap(l => (l.img ? [l.img] : []));

export const planDrawn = (plan?: SitePlan): boolean => !!plan?.levels.some(q => q.pts.length || q.panels.length || q.rooms);
