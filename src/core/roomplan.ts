import type { GapKind, PlanGap, PlanLevel, PlanRoom, SitePlan } from './planpoints';
import { PLAN_GAPS, PLAN_GRID, PLAN_ROOMS, ROOM_CORNERS } from './planpoints';
import { unitMm } from './planscale';

export type Rect = [number, number, number, number];

export interface Edge {
  v: boolean;
  c: number;
  a: number;
  b: number;
  out: 1 | -1;
}

export const GAP_MM: Record<GapKind, number> = { door: 800, win: 1400 };
export const GAP_NAME: Record<GapKind, string> = { door: 'Дверь', win: 'Окно' };
export const GAP_MIN = 400;
export const GAP_MAX = 6000;
export const ROOM_MIN = 500;
const WALL_MAX = 600;
const ON_LINE = 0.5;
const JOIN_MM = 250;

const tenth = (v: number): number => Math.round(v * 10) / 10;
const uniq = (v: number[]): number[] => [...new Set(v)].sort((a, b) => a - b);

export const rectAt = ([l, t, r, b]: Rect): number[] => [l, t, r, t, r, b, l, b].map(tenth);

export const isRect = (at: number[]): boolean => at.length === 8;

export const boxOf = (at: number[]): Rect => {
  const xs = at.filter((_v, i) => i % 2 === 0);
  const ys = at.filter((_v, i) => i % 2 === 1);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

const signed = (at: number[]): number => {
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
    const [x1, y1] = [at[k * 2], at[k * 2 + 1]];
    const j = ((k + 1) * 2) % at.length;
    const [x2, y2] = [at[j], at[j + 1]];
    const v = x1 === x2;
    const way = v ? Math.sign(y2 - y1) : -Math.sign(x2 - x1);
    return { v, c: v ? x1 : y1, a: v ? Math.min(y1, y2) : Math.min(x1, x2), b: v ? Math.max(y1, y2) : Math.max(x1, x2), out: way * cw > 0 ? 1 : -1 };
  });
}

export const offWallOf = (at: number[], x: number, y: number): number => Math.min(...edgesOf(at).map(e => {
  const [along, off] = e.v ? [y, x] : [x, y];
  return Math.hypot(off - e.c, along - Math.min(e.b, Math.max(e.a, along)));
}));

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
  const same = (a: number[], b: number[]): boolean => {
    const ea = edgesOf(a);
    const eb = edgesOf(b);
    return signed(a) * signed(b) > 0 && ea.every((e, k) => eb[k].b - eb[k].a > 0.5 && e.v === eb[k].v && e.out === eb[k].out);
  };
  return same(at, out) ? out : at;
}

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

export const addRoom = (lv: PlanLevel, r: PlanRoom): PlanLevel => ((lv.rooms?.length ?? 0) < PLAN_ROOMS ? putRooms(lv, [...(lv.rooms ?? []), r]) : lv);
export const setRoom = (lv: PlanLevel, id: string, v: Partial<Pick<PlanRoom, 'name' | 'at'>>): PlanLevel => putRooms(lv, (lv.rooms ?? []).map(r => (r.id === id ? { ...r, ...v } : r)));

export interface WallSpot {
  x: number;
  y: number;
  v: boolean;
  edge: Edge;
}

export function nearWall(lv: PlanLevel, x: number, y: number, reach: number): WallSpot | null {
  let best: (WallSpot & { d: number }) | null = null;
  for (const r of lv.rooms ?? []) {
    for (const e of edgesOf(r.at)) {
      const [along, off] = e.v ? [y, x] : [x, y];
      const s = Math.min(e.b, Math.max(e.a, along));
      const d = Math.hypot(off - e.c, along - s);
      if (d <= reach && (!best || d < best.d)) best = { x: tenth(e.v ? e.c : s), y: tenth(e.v ? s : e.c), v: e.v, edge: e, d };
    }
  }
  return best && { x: best.x, y: best.y, v: best.v, edge: best.edge };
}

export const wallReach = (lv: PlanLevel): number => {
  const mm = unitMm(lv);
  return mm ? WALL_MAX / mm : 0;
};

export function fitGap(e: Edge, along: number, w: number): { at: number; w: number } {
  const size = Math.min(w, e.b - e.a);
  return { at: tenth(Math.min(e.b - size / 2, Math.max(e.a + size / 2, along))), w: tenth(size) };
}

export const gapFrom = (id: string, k: GapKind, s: WallSpot, along: number, w: number): PlanGap => {
  const g = fitGap(s.edge, along, w);
  return { id, k, x: s.v ? s.x : g.at, y: s.v ? g.at : s.y, w: g.w, ...(s.v ? { v: true as const } : {}) };
};

export const addGap = (lv: PlanLevel, g: PlanGap): PlanLevel => ((lv.gaps?.length ?? 0) < PLAN_GAPS ? putGaps(lv, [...(lv.gaps ?? []), g]) : lv);

export function setGap(lv: PlanLevel, id: string, v: { k?: GapKind; w?: number }): PlanLevel {
  return putGaps(lv, (lv.gaps ?? []).map(g => {
    if (g.id !== id) return g;
    const s = v.w === undefined ? null : nearWall(lv, g.x, g.y, wallReach(lv));
    const next = s && v.w !== undefined ? gapFrom(id, g.k, s, g.v ? g.y : g.x, v.w) : g;
    return { ...next, ...(v.k ? { k: v.k } : {}) };
  }));
}

export function moveGap(lv: PlanLevel, id: string, x: number, y: number): PlanLevel {
  const s = nearWall(lv, x, y, PLAN_GRID * 10);
  return s ? putGaps(lv, (lv.gaps ?? []).map(g => (g.id === id ? gapFrom(id, g.k, s, s.v ? s.y : s.x, g.w) : g))) : lv;
}

export const dropGap = (lv: PlanLevel, id: string): PlanLevel => putGaps(lv, (lv.gaps ?? []).filter(g => g.id !== id));

export function roomGaps(lv: PlanLevel, r: PlanRoom): PlanGap[] {
  const reach = wallReach(lv);
  const edges = edgesOf(r.at);
  return (lv.gaps ?? []).filter(g => edges.some(e => {
    const [along, off] = alongOff(g);
    const out = (off - e.c) * e.out;
    return e.v === !!g.v && along > e.a && along < e.b && out >= -0.5 && out <= reach;
  }));
}

const alongOff = (g: PlanGap): [number, number] => (g.v ? [g.y, g.x] : [g.x, g.y]);

export function reshapeRoom(lv: PlanLevel, id: string, shape: number[], { from = lv, join = false }: { from?: PlanLevel; join?: boolean } = {}): PlanLevel {
  const was = from.rooms?.find(r => r.id === id);
  if (!was) return lv;
  const at = shape.map((v, i) => tenth(Math.min(i % 2 ? PLAN_GRID * lv.ratio : PLAN_GRID, Math.max(0, v))));
  const next = setRoom(lv, id, { at });
  if (!from.gaps) return next;
  const old = edgesOf(was.at);
  const now = edgesOf(at);
  const reach = wallReach(lv);
  const others = (next.rooms ?? []).filter(r => r.id !== id);
  return putGaps(next, from.gaps.flatMap((g): PlanGap[] => {
    const [along, off] = alongOff(g);
    const k = old.findIndex(e => e.v === !!g.v && Math.abs(off - e.c) <= ON_LINE && along >= e.a && along <= e.b);
    if (k < 0) return [g];
    const e = old[k];
    const like = now.filter(q => q.v === e.v && q.out === e.out);
    const same = !join && now.length === old.length ? like.find(q => q === now[k]) ?? like[0]
      : like.filter(q => along >= q.a && along <= q.b && Math.abs(q.c - e.c) <= reach).sort((a, b) => Math.abs(a.c - e.c) - Math.abs(b.c - e.c))[0];
    if (!same) return others.some(r => roomGaps({ ...next, gaps: [g] }, r).length) ? [g] : [];
    const f = fitGap(same, along, g.w);
    return [{ ...g, w: f.w, x: g.v ? same.c : f.at, y: g.v ? f.at : same.c }];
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

export function mainRect(at: number[]): Rect {
  const xs = [...new Set(at.filter((_v, i) => i % 2 === 0))].sort((a, b) => a - b);
  const ys = [...new Set(at.filter((_v, i) => i % 2 === 1))].sort((a, b) => a - b);
  const inside = xs.slice(1).map((x, i) => ys.slice(1).map((y, k) => insideRoom(at, (x + xs[i]) / 2, (y + ys[k]) / 2)));
  let best = 0;
  let out: Rect = [at[0], at[1], at[0], at[1]];
  for (let l = 0; l < inside.length; l++) for (let r = l; r < inside.length; r++) for (let t = 0; t < ys.length - 1; t++) for (let b = t; b < ys.length - 1; b++) {
    if (!inside.slice(l, r + 1).every(col => col.slice(t, b + 1).every(Boolean))) break;
    const size = (xs[r + 1] - xs[l]) * (ys[b + 1] - ys[t]);
    if (size > best) {
      best = size;
      out = [xs[l], ys[t], xs[r + 1], ys[b + 1]];
    }
  }
  return out;
}
