import type { GapKind, PlanGap, PlanLevel, PlanRoom, SitePlan, Swing } from './planpoints';
import { HOLE_MIN, PLAN_GAPS, PLAN_GRID, PLAN_ROOMS, ROOM_CORNERS, isSimple, isSquare } from './planpoints';
import { unitMm } from './planscale';

export type Rect = [number, number, number, number];

export interface Edge {
  x: number;
  y: number;
  ux: number;
  uy: number;
  len: number;
  nx: number;
  ny: number;
}

export const GAP_MM: Record<GapKind, number> = { door: 800, win: 1400 };
export const GAP_NAME: Record<GapKind, string> = { door: 'Дверь', win: 'Окно' };
export const DOOR_H = 2100;
export const WIN_H = 1400;
export const WIN_LOW = 900;
export const GAP_MIN = 400;
export const GAP_MAX = 6000;
export const ROOM_MIN = 500;
const WALL_MAX = 600;
const ON_LINE = 0.5;
const JOIN_MM = 250;
const SAME_WAY = Math.sin((8 * Math.PI) / 180);
const EDGE_MIN = 2;
const SIDE_SAME = 0.25;

const tenth = (v: number): number => Math.round(v * 10) / 10;
const uniq = (v: number[]): number[] => [...new Set(v)].sort((a, b) => a - b);

export const rectAt = ([l, t, r, b]: Rect): number[] => [l, t, r, t, r, b, l, b].map(tenth);

export const isRect = (at: number[]): boolean => at.length === 8 && isSquare(at);

export const boxOf = (at: number[]): Rect => {
  const xs = at.filter((_v, i) => i % 2 === 0);
  const ys = at.filter((_v, i) => i % 2 === 1);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

export const signed = (at: number[]): number => {
  let s = 0;
  for (let i = 0; i < at.length; i += 2) {
    const j = (i + 2) % at.length;
    s += at[i] * at[j + 1] - at[j] * at[i + 1];
  }
  return s / 2;
};

export const roomArea = (at: number[], mm: number): number => (Math.abs(signed(at)) * mm * mm) / 1e6;

export function insideRoom(at: number[], x: number, y: number): boolean {
  let on = false;
  for (let i = 0; i < at.length; i += 2) {
    const j = (i + 2) % at.length;
    if (at[i + 1] > y !== at[j + 1] > y && x < ((at[j] - at[i]) * (y - at[i + 1])) / (at[j + 1] - at[i + 1]) + at[i]) on = !on;
  }
  return on;
}

export const roomAt = (lv: PlanLevel, x: number, y: number): PlanRoom | undefined => [...(lv.rooms ?? [])].reverse().find(r => insideRoom(r.at, x, y));

export function edgesOf(at: number[]): Edge[] {
  const cw = signed(at) > 0 ? 1 : -1;
  return Array.from({ length: at.length / 2 }, (_x, k) => {
    const j = ((k + 1) * 2) % at.length;
    const [dx, dy] = [at[j] - at[k * 2], at[j + 1] - at[k * 2 + 1]];
    const len = Math.hypot(dx, dy) || 1;
    const back = dx < 0 || (dx === 0 && dy < 0);
    const way = back ? -1 : 1;
    return {
      x: at[back ? j : k * 2],
      y: at[back ? j + 1 : k * 2 + 1],
      ux: (dx * way) / len || 0,
      uy: (dy * way) / len || 0,
      len,
      nx: (dy * cw) / len || 0,
      ny: (-dx * cw) / len || 0
    };
  });
}

export function clockOrder(at: number[]): number[] {
  const edges = edgesOf(at);
  const all = signed(at) > 0 ? edges.map((_e, i) => i) : edges.map((_e, i) => edges.length - 1 - i);
  const top = all.reduce((best, k, i) => {
    const [e, b] = [edges[k], edges[all[best]]];
    return e.ny < b.ny - 1e-6 || (Math.abs(e.ny - b.ny) < 1e-6 && e.y < b.y) ? i : best;
  }, 0);
  return [...all.slice(top), ...all.slice(0, top)];
}

export const alongOf = (e: Edge, x: number, y: number): number => (x - e.x) * e.ux + (y - e.y) * e.uy;
export const offOf = (e: Edge, x: number, y: number): number => (x - e.x) * e.nx + (y - e.y) * e.ny;
export const spotOn = (e: Edge, t: number, off = 0): [number, number] => [e.x + e.ux * t + e.nx * off, e.y + e.uy * t + e.ny * off];
export const facing = (a: Edge, b: Edge): number => a.nx * b.nx + a.ny * b.ny;

export function gapSpan(g: Pick<PlanGap, 'k' | 'h' | 'b'>, ceil: number): [number, number] {
  const low = g.k === 'door' ? 0 : Math.min(g.b ?? WIN_LOW, ceil - HOLE_MIN);
  return [low, Math.min(ceil, low + (g.h ?? (g.k === 'door' ? DOOR_H : WIN_H)))];
}

export const isTall = (g: Pick<PlanGap, 'k' | 'h' | 'b'>): boolean => g.h !== undefined && (g.k === 'door' || g.b !== undefined);

const heights = ({ h, b, o }: PlanGap): Pick<PlanGap, 'h' | 'b' | 'o'> => ({ ...(h === undefined ? {} : { h }), ...(b === undefined ? {} : { b }), ...(o === undefined ? {} : { o }) });

export function gapWay(g: PlanGap): [number, number] {
  if (g.v) return [0, 1];
  const a = ((g.a ?? 0) * Math.PI) / 180;
  return [Math.cos(a), Math.sin(a)];
}

const slopeOf = (e: Edge): { v?: true; a?: number } => {
  const a = tenth((Math.atan2(e.uy, e.ux) * 180) / Math.PI);
  return Math.abs(a) === 90 ? { v: true } : a ? { a } : {};
};

const sameWay = (e: Edge, g: PlanGap): boolean => {
  const [x, y] = gapWay(g);
  return Math.abs(e.ux * y - e.uy * x) < SAME_WAY;
};

export interface GapFace {
  room: number;
  side: number;
  edge: Edge;
  off: number;
}

export function gapFaces(lv: PlanLevel, g: PlanGap): GapFace[] {
  const reach = wallReach(lv);
  const all = (lv.rooms ?? []).flatMap((r, room) => edgesOf(r.at).map((edge, side): GapFace => ({ room, side, edge, off: offOf(edge, g.x, g.y) })))
    .filter(f => holdsGap(f.edge, g, -ON_LINE, reach))
    .sort((a, b) => Math.abs(a.off) - Math.abs(b.off));
  const [one] = all;
  if (!one) return [];
  const two = all.filter(f => f.room !== one.room && facing(f.edge, one.edge) < -0.9).sort((a, b) => a.off - b.off)[0];
  return two ? [one, two] : [one];
}

export const holdsGap = (e: Edge, g: PlanGap, lo: number, hi: number): boolean => {
  const along = alongOf(e, g.x, g.y);
  const off = offOf(e, g.x, g.y);
  return sameWay(e, g) && along > 0 && along < e.len && off >= lo && off <= hi;
};

const awayOf = (e: Edge, x: number, y: number): { t: number; d: number } => {
  const along = alongOf(e, x, y);
  const t = Math.min(e.len, Math.max(0, along));
  return { t, d: Math.hypot(offOf(e, x, y), along - t) };
};

export const offWallOf = (at: number[], x: number, y: number): number => Math.min(...edgesOf(at).map(e => awayOf(e, x, y).d));

function outline(cells: (x: number, y: number) => boolean, xs: number[], ys: number[]): number[] | null {
  const next = new Map<string, [number, number]>();
  const go = (x1: number, y1: number, x2: number, y2: number): boolean => {
    const k = x1 + ' ' + y1;
    if (next.has(k)) return false;
    next.set(k, [x2, y2]);
    return true;
  };
  const on = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < xs.length - 1 && j < ys.length - 1 && cells((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2);
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      if (!on(i, j)) continue;
      const [l, r, t, b] = [xs[i], xs[i + 1], ys[j], ys[j + 1]];
      if (!on(i, j - 1) && !go(l, t, r, t)) return null;
      if (!on(i + 1, j) && !go(r, t, r, b)) return null;
      if (!on(i, j + 1) && !go(r, b, l, b)) return null;
      if (!on(i - 1, j) && !go(l, b, l, t)) return null;
    }
  }
  const first = next.keys().next().value;
  if (first === undefined) return null;
  const path: [number, number][] = [];
  let k = first;
  do {
    const to = next.get(k);
    if (!to) return null;
    next.delete(k);
    path.push(to);
    k = to[0] + ' ' + to[1];
  } while (k !== first);
  if (next.size) return null;
  const n = path.length;
  return path.filter((p, i) => {
    const a = path[(i + n - 1) % n];
    const b = path[(i + 1) % n];
    return !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1]));
  }).flat();
}

export function joinRect(at: number[], rect: Rect, near: number): number[] | null {
  if (!isSquare(at)) return null;
  const xs = uniq(at.filter((_v, i) => i % 2 === 0));
  const ys = uniq(at.filter((_v, i) => i % 2 === 1));
  const pull = (v: number, to: number[]): number => {
    const best = to.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
    return Math.abs(best - v) <= near ? best : tenth(v);
  };
  const [l, r] = [pull(rect[0], xs), pull(rect[2], xs)];
  const [t, b] = [pull(rect[1], ys), pull(rect[3], ys)];
  if (r <= l || b <= t) return null;
  const got = outline((x, y) => insideRoom(at, x, y) || (x > l && x < r && y > t && y < b), uniq([...xs, l, r]), uniq([...ys, t, b]));
  return got && got.length <= ROOM_CORNERS * 2 ? got : null;
}

export const joinReach = (mm: number): number => (mm ? JOIN_MM / mm : 0);

export function moveCorner(at: number[], i: number, x: number, y: number): number[] {
  const n = at.length / 2;
  const prev = (i + n - 1) % n;
  const next = (i + 1) % n;
  const mate = at[prev * 2] === at[i * 2] ? prev : next;
  const other = mate === prev ? next : prev;
  const out = [...at];
  out[i * 2] = out[mate * 2] = tenth(x);
  out[i * 2 + 1] = out[other * 2 + 1] = tenth(y);
  const eb = edgesOf(out);
  const same = signed(at) * signed(out) > 0 && edgesOf(at).every((e, k) => eb[k].len > 0.5 && e.ux === eb[k].ux && facing(e, eb[k]) > 0);
  return same ? out : at;
}

const sound = (at: number[], was: number[]): number[] =>
  (isSimple(at) && signed(at) * signed(was) > 0 && edgesOf(at).every(e => e.len >= EDGE_MIN) ? at : was);

export function moveFree(at: number[], i: number, x: number, y: number): number[] {
  const out = [...at];
  out[i * 2] = tenth(x);
  out[i * 2 + 1] = tenth(y);
  return sound(out, at);
}

export const addCorner = (at: number[], i: number, x: number, y: number): number[] =>
  sound([...at.slice(0, (i + 1) * 2), tenth(x), tenth(y), ...at.slice((i + 1) * 2)], at);

export const dropCorner = (at: number[], i: number): number[] => sound(at.filter((_v, k) => k >> 1 !== i), at);

export function resizeRoom(at: number[], w: number | null, h: number | null): number[] {
  if (!isRect(at)) return at;
  const [l, t, r, b] = boxOf(at);
  return rectAt([l, t, w === null ? r : l + w, h === null ? b : t + h]);
}

const putRooms = (lv: PlanLevel, rooms: PlanRoom[]): PlanLevel => {
  const { rooms: _r, ...rest } = lv;
  void _r;
  return rooms.length ? { ...rest, rooms } : rest;
};
const putGaps = (lv: PlanLevel, gaps: PlanGap[]): PlanLevel => {
  const { gaps: _g, ...rest } = lv;
  void _g;
  return gaps.length ? { ...rest, gaps } : rest;
};

const tidyRoom = (r: PlanRoom): PlanRoom => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)) as unknown as PlanRoom;

export const addRoom = (lv: PlanLevel, r: PlanRoom): PlanLevel => ((lv.rooms?.length ?? 0) < PLAN_ROOMS ? putRooms(lv, [...(lv.rooms ?? []), r]) : lv);
export const setRoom = (lv: PlanLevel, id: string, v: Partial<Omit<PlanRoom, 'id'>>): PlanLevel => putRooms(lv, (lv.rooms ?? []).map(r => (r.id === id ? tidyRoom({ ...r, ...v }) : r)));

export interface WallSpot {
  x: number;
  y: number;
  t: number;
  edge: Edge;
}

export function nearWall(lv: PlanLevel, x: number, y: number, reach: number): WallSpot | null {
  let best: { t: number; d: number; edge: Edge } | null = null;
  for (const r of lv.rooms ?? []) {
    for (const edge of edgesOf(r.at)) {
      const { t, d } = awayOf(edge, x, y);
      if (d <= reach && (!best || d < best.d)) best = { t, d, edge };
    }
  }
  if (!best) return null;
  const [sx, sy] = spotOn(best.edge, best.t);
  return { x: tenth(sx), y: tenth(sy), t: best.t, edge: best.edge };
}

export const canFlat = (lv: PlanLevel): boolean => unitMm(lv) > 0 && !!lv.rooms?.length;

export const flatLevels = (plan: SitePlan | undefined): number[] => (plan?.levels ?? []).flatMap((lv, i) => (canFlat(lv) ? [i] : []));

export function longWall(lv: PlanLevel): number[] | null {
  const best = (lv.rooms ?? []).flatMap(r => edgesOf(r.at)).reduce<Edge | null>((a, b) => (a && a.len >= b.len ? a : b), null);
  return best && [best.x, best.y, best.x + best.ux * best.len, best.y + best.uy * best.len];
}

export const wallReach = (lv: PlanLevel): number => {
  const mm = unitMm(lv);
  return mm ? WALL_MAX / mm : 0;
};

export function fitGap(e: Edge, along: number, w: number): { t: number; w: number } {
  const size = Math.min(w, e.len);
  return { t: Math.min(e.len - size / 2, Math.max(size / 2, along)), w: tenth(size) };
}

export function gapFrom(id: string, k: GapKind, { edge }: Pick<WallSpot, 'edge'>, along: number, w: number): PlanGap {
  const g = fitGap(edge, along, w);
  const [x, y] = spotOn(edge, g.t);
  return { id, k, x: tenth(x), y: tenth(y), w: g.w, ...slopeOf(edge) };
}

export const addGap = (lv: PlanLevel, g: PlanGap): PlanLevel => ((lv.gaps?.length ?? 0) < PLAN_GAPS ? putGaps(lv, [...(lv.gaps ?? []), g]) : lv);

export interface GapEdit {
  k?: GapKind;
  w?: number;
  h?: number | null;
  b?: number | null;
  o?: Swing;
}

export function setGap(lv: PlanLevel, id: string, v: GapEdit): PlanLevel {
  return putGaps(lv, (lv.gaps ?? []).map(g => {
    if (g.id !== id) return g;
    const s = v.w === undefined ? null : nearWall(lv, g.x, g.y, wallReach(lv));
    const next = s && v.w !== undefined ? { ...gapFrom(id, g.k, s, s.t, v.w), ...heights(g) } : g;
    if (v.k && v.k !== g.k) {
      const { h: _h, b: _b, o: _o, ...rest } = next;
      void _h;
      void _b;
      void _o;
      return { ...rest, k: v.k };
    }
    const { h = next.h, b = next.b } = v;
    const { h: _h, b: _b, ...rest } = next;
    void _h;
    void _b;
    return { ...rest, ...(h == null ? {} : { h }), ...(b == null ? {} : { b }), ...(v.o === undefined ? {} : { o: v.o }) };
  }));
}

export function moveGap(lv: PlanLevel, id: string, x: number, y: number): PlanLevel {
  const s = nearWall(lv, x, y, PLAN_GRID * 10);
  return s ? putGaps(lv, (lv.gaps ?? []).map(g => (g.id === id ? { ...gapFrom(id, g.k, s, s.t, g.w), ...heights(g) } : g))) : lv;
}

export const dropGap = (lv: PlanLevel, id: string): PlanLevel => putGaps(lv, (lv.gaps ?? []).filter(g => g.id !== id));

export function roomGaps(lv: PlanLevel, r: PlanRoom): PlanGap[] {
  const i = (lv.rooms ?? []).findIndex(q => q.id === r.id);
  return (lv.gaps ?? []).filter(g => gapFaces(lv, g).some(f => f.room === i));
}

const vecOf = (at: number[], i: number): [number, number] => {
  const j = (i * 2 + 2) % at.length;
  return [at[j] - at[i * 2], at[j + 1] - at[i * 2 + 1]];
};

function keptSizes(was: PlanRoom, at: number[]): number[] | undefined {
  if (!was.sz) return undefined;
  const free = new Set(was.sz.flatMap((v, i) => (v ? [i] : [])));
  const out = Array.from({ length: at.length / 2 }, (_x, k) => {
    const [dx, dy] = vecOf(at, k);
    const same = [...free].filter(i => {
      const [ox, oy] = vecOf(was.at, i);
      return Math.hypot(dx - ox, dy - oy) < SIDE_SAME;
    }).sort((a, b) => Math.abs(a - k) - Math.abs(b - k))[0];
    if (same === undefined) return 0;
    free.delete(same);
    return was.sz?.[same] ?? 0;
  });
  return out.some(Boolean) ? out : undefined;
}

export function reshapeRoom(lv: PlanLevel, id: string, shape: number[], { from = lv, join = false }: { from?: PlanLevel; join?: boolean } = {}): PlanLevel {
  const was = from.rooms?.find(r => r.id === id);
  if (!was) return lv;
  const at = shape.map((v, i) => tenth(Math.min(i % 2 ? PLAN_GRID * lv.ratio : PLAN_GRID, Math.max(0, v))));
  const next = setRoom(lv, id, { at, sz: keptSizes(was, at) });
  if (!from.gaps) return next;
  const old = edgesOf(was.at);
  const now = edgesOf(at);
  const reach = wallReach(lv);
  const others = (next.rooms ?? []).filter(r => r.id !== id);
  const lone = at.length === was.at.length && at.filter((v, i) => i % 2 === 0 && (v !== was.at[i] || at[i + 1] !== was.at[i + 1])).length < 2;
  return putGaps(next, from.gaps.flatMap((g): PlanGap[] => {
    const k = old.findIndex(e => holdsGap(e, g, -ON_LINE, ON_LINE));
    if (k < 0) return [g];
    const e = old[k];
    const like = now.filter(q => facing(q, e) > 0.5);
    const away = (q: Edge): number => Math.abs(offOf(q, g.x, g.y));
    const same = !join && now.length === old.length ? (lone ? now[k] : like.find(q => q === now[k]) ?? like[0])
      : like.filter(q => { const t = alongOf(q, g.x, g.y); return t >= 0 && t <= q.len && away(q) <= reach; }).sort((a, b) => away(a) - away(b))[0];
    if (!same) return others.some(r => roomGaps({ ...next, gaps: [g] }, r).length) ? [g] : [];
    return [{ ...gapFrom(g.id, g.k, { edge: same }, alongOf(same, g.x, g.y), g.w), ...heights(g) }];
  }));
}

export function dropRoom(lv: PlanLevel, id: string): PlanLevel {
  const next = putRooms(lv, (lv.rooms ?? []).filter(r => r.id !== id));
  const held = new Set((next.rooms ?? []).flatMap(r => roomGaps(next, r).map(g => g.id)));
  return putGaps(next, (next.gaps ?? []).filter(g => held.has(g.id)));
}

export const roomsArea = (lv: PlanLevel): number => (lv.rooms ?? []).reduce((s, r) => s + roomArea(r.at, unitMm(lv)), 0);

export const isPlainName = (name: string): boolean => /^(Помещение \d+)?$/.test(name.trim());

export function freeName(lv: PlanLevel): string {
  const used = new Set((lv.rooms ?? []).map(r => r.name));
  let n = (lv.rooms?.length ?? 0) + 1;
  while (used.has('Помещение ' + n)) n++;
  return 'Помещение ' + n;
}

export const isFreeName = (name: string): boolean => !name || /^Помещение \d+$/.test(name);

export function nameIn(plan: SitePlan, name: string, id: string): string {
  const used = new Set(plan.levels.flatMap(lv => (lv.rooms ?? []).filter(r => r.id !== id).map(r => r.name.trim().toLowerCase())));
  let out = name;
  for (let n = 2; used.has(out.toLowerCase()); n++) out = name + ' ' + n;
  return out;
}

export interface MainBox {
  x: number;
  y: number;
  ux: number;
  uy: number;
  w: number;
  h: number;
}

const STEPS = 20;

const linesOf = (v: number[], fine: boolean): number[] => {
  const [lo, hi] = [Math.min(...v), Math.max(...v)];
  return uniq(fine ? [...v, ...Array.from({ length: STEPS - 1 }, (_x, k) => lo + ((hi - lo) * (k + 1)) / STEPS)] : v);
};

function roomyRect(at: number[], fine: boolean): Rect {
  const xs = linesOf(at.filter((_v, i) => i % 2 === 0), fine);
  const ys = linesOf(at.filter((_v, i) => i % 2 === 1), fine);
  const free = ys.slice(1).map((b, k) => xs.slice(1).map((r, i) => {
    const [l, t] = [xs[i], ys[k]];
    const [px, py] = [(r - l) / 50, (b - t) / 50];
    const spots: [number, number][] = [[(l + r) / 2, (t + b) / 2], ...(fine ? [[l + px, t + py], [r - px, t + py], [r - px, b - py], [l + px, b - py]] as [number, number][] : [])];
    return spots.every(([x, y]) => insideRoom(at, x, y));
  }));
  let best = 0;
  let out: Rect = [at[0], at[1], at[0], at[1]];
  for (let t = 0; t < free.length; t++) {
    const open = xs.slice(1).map(() => true);
    for (let b = t; b < free.length; b++) {
      for (let i = 0, from = 0; i <= open.length; i++) {
        if (i < open.length && (open[i] &&= free[b][i])) continue;
        const size = (xs[i] - xs[from]) * (ys[b + 1] - ys[t]);
        if (size > best) {
          best = size;
          out = [xs[from], ys[t], xs[i], ys[b + 1]];
        }
        from = i + 1;
      }
    }
  }
  return out;
}

const boxes = new WeakMap<number[], { flat?: Rect; main?: MainBox }>();
const boxesOf = (at: number[]): { flat?: Rect; main?: MainBox } => {
  const was = boxes.get(at) ?? {};
  boxes.set(at, was);
  return was;
};

export const mainRect = (at: number[]): Rect => (boxesOf(at).flat ??= roomyRect(at, !isSquare(at)));

export function mainBox(at: number[]): MainBox {
  const was = boxesOf(at);
  if (was.main) return was.main;
  const fine = !isSquare(at);
  const edges = edgesOf(at);
  const long = Math.max(...edges.map(e => e.len));
  const ways = [[1, 0], ...(fine ? edges.filter(e => e.len > long / 3).map(e => [e.ux, e.uy]) : [])];
  let out: MainBox = { x: 0, y: 0, ux: 1, uy: 0, w: 0, h: 0 };
  for (const [ux, uy] of ways) {
    const flat = at.flatMap((v, k) => (k % 2 ? [] : [v * ux + at[k + 1] * uy, at[k + 1] * ux - v * uy]));
    const [l, t, r, b] = roomyRect(flat, fine);
    const [cx, cy] = [(l + r) / 2, (t + b) / 2];
    if ((r - l) * (b - t) > out.w * out.h * 1.02) out = { x: cx * ux - cy * uy, y: cx * uy + cy * ux, ux, uy, w: r - l, h: b - t };
  }
  was.main = out;
  return out;
}
