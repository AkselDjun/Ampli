import type { PlanGap, PlanLevel, PlanRoom, Swing } from './planpoints';
import { CEIL_DEF, isSimple } from './planpoints';
import type { Edge } from './roomplan';
import { DOOR_H, WIN_H, WIN_LOW, alongOf, boxOf, edgesOf, facing, gapFaces, gapWay, insideRoom, isTall, offOf, reshapeRoom, resizeRoom, roomArea, setRoom, wallReach } from './roomplan';
import { unitMm } from './planscale';
import { isWetRoom } from './wet';

export const SIZE_TOL = 10;
export const OUT_TYP = 400;
export const RAIL_TYP = 1100;
const SIDE_MIN = 100;
const LOOSE = 1e-4;
const PROBE = 60;

type V = [number, number];

const vecs = (at: number[]): V[] => Array.from({ length: at.length / 2 }, (_x, i) => {
  const j = (i * 2 + 2) % at.length;
  return [at[j] - at[i * 2], at[j + 1] - at[i * 2 + 1]];
});

export const sidesOf = (at: number[], mm: number): number[] => vecs(at).map(v => Math.hypot(...v) * mm);

interface Spread {
  add: number[];
  left: V;
}

function spreadOver(u: V[], w: number[], r: V): Spread {
  const [a, b, d] = u.reduce(([x, y, z], [ux, uy], i) => [x + w[i] * ux * ux, y + w[i] * ux * uy, z + w[i] * uy * uy], [0, 0, 0]);
  const mid = (a + d) / 2;
  const far = Math.hypot((a - d) / 2, b);
  const turn = 0.5 * Math.atan2(2 * b, a - d);
  const axes: [number, V][] = [[mid + far, [Math.cos(turn), Math.sin(turn)]], [mid - far, [-Math.sin(turn), Math.cos(turn)]]];
  const scale = Math.max(1, ...w);
  let left: V = [0, 0];
  let lam: V = [0, 0];
  axes.forEach(([size, e]) => {
    const part = r[0] * e[0] + r[1] * e[1];
    if (size > LOOSE * scale) lam = [lam[0] + (part / size) * e[0], lam[1] + (part / size) * e[1]];
    else left = [left[0] + part * e[0], left[1] + part * e[1]];
  });
  return { add: u.map(([ux, uy], i) => -w[i] * (ux * lam[0] + uy * lam[1])), left };
}

export interface Solved {
  at: number[];
  off: number;
  sides: number[];
}

export function solveSides(at: number[], sz: number[], mm: number): Solved | null {
  const all = vecs(at);
  const len = all.map(v => Math.hypot(...v));
  const u = all.map(([x, y], i): V => [x / len[i], y / len[i]]);
  const want = len.map((l, i) => (sz[i] ? sz[i] / mm : l));
  const gone = want.reduce<V>((s, l, i) => [s[0] + l * u[i][0], s[1] + l * u[i][1]], [0, 0]);
  const free = spreadOver(u, len.map((l, i) => (sz[i] ? 0 : l)), gone);
  const off = Math.hypot(...free.left) * mm;
  const even = spreadOver(u, len.map((_l, i) => (sz[i] ? 1 : 0)), free.left);
  const got = want.map((l, i) => l + free.add[i] + even.add[i]);
  if (got.some(l => l * mm < SIDE_MIN)) return null;
  const pts: number[] = [at[0], at[1]];
  got.slice(0, -1).forEach((l, i) => pts.push(pts[i * 2] + l * u[i][0], pts[i * 2 + 1] + l * u[i][1]));
  const [was, now] = [boxOf(at), boxOf(pts)];
  const next = pts.map((v, i) => Math.round((v + was[i % 2] - now[i % 2]) * 10) / 10);
  const bad = off > SIZE_TOL ? u.flatMap((q, i) => (sz[i] && Math.abs(q[0] * free.left[0] + q[1] * free.left[1]) > 0.3 * Math.hypot(...free.left) ? [i] : [])) : [];
  return isSimple(next) ? { at: next, off, sides: bad } : null;
}

export function setSides(lv: PlanLevel, id: string, sz: number[], from: PlanLevel = lv): PlanLevel | null {
  const r = from.rooms?.find(q => q.id === id);
  const mm = unitMm(lv);
  if (!r || !mm) return null;
  const s = sz.some(Boolean) ? solveSides(r.at, sz, mm) : { at: r.at };
  if (!s) return null;
  return setRoom(reshapeRoom(lv, id, s.at, { from }), id, { sz: sz.some(Boolean) ? sz : undefined });
}

export function setSide(lv: PlanLevel, id: string, i: number, mm: number | null, from: PlanLevel = lv): PlanLevel | null {
  const r = from.rooms?.find(q => q.id === id);
  if (!r) return null;
  return setSides(lv, id, Array.from({ length: r.at.length / 2 }, (_x, k) => (k === i ? Math.round(mm ?? 0) : r.sz?.[k] ?? 0)), from);
}

export function sizeRect(lv: PlanLevel, id: string, w: number | null, h: number | null, from: PlanLevel = lv): PlanLevel {
  const r = from.rooms?.find(q => q.id === id);
  if (!r) return lv;
  const mm = unitMm(lv);
  const at = resizeRoom(r.at, w, h);
  const sz = edgesOf(r.at).map((e, i) => (Math.abs(e.ux) > 0.5 ? (w === null ? r.sz?.[i] ?? 0 : Math.round(w * mm)) : h === null ? r.sz?.[i] ?? 0 : Math.round(h * mm)));
  return setRoom(reshapeRoom(lv, id, at, { from }), id, { sz });
}

export const resolveSizes = (lv: PlanLevel): PlanLevel => (lv.rooms ?? []).reduce((q, r) => (r.sz ? setSides(q, r.id, r.sz) ?? q : q), lv);

export function isSized(r: PlanRoom): boolean {
  const all = vecs(r.at).filter((_v, i) => !r.sz?.[i]).map(([x, y]) => Math.atan2(y, x));
  return all.length <= 2 && (all.length < 2 || Math.abs(Math.sin(all[0] - all[1])) > 0.05);
}

export function gapRooms(lv: PlanLevel, g: PlanGap): [number, number] {
  const mm = unitMm(lv);
  const [ux, uy] = gapWay(g);
  const find = (way: number): number => {
    for (let off = PROBE / mm; off <= wallReach(lv) + PROBE / mm; off += PROBE / mm / 2) {
      const i = (lv.rooms ?? []).findIndex(r => insideRoom(r.at, g.x - uy * off * way, g.y + ux * off * way));
      if (i >= 0) return i;
    }
    return -1;
  };
  return [find(1), find(-1)];
}

export const swingOf = (hinge: 0 | 1, side: 0 | 1): Swing => (1 + hinge + side * 2) as Swing;
export const hingeOf = (o: Swing): 0 | 1 => ((o - 1) % 2) as 0 | 1;
export const sideOf = (o: Swing): 0 | 1 => (o > 2 ? 1 : 0);

export function typicalSwing(lv: PlanLevel, g: PlanGap): Swing {
  const rooms = lv.rooms ?? [];
  const [a, b] = gapRooms(lv, g);
  const score = (i: number, other: number): number => {
    if (i < 0) return other < 0 ? 0 : 1;
    const r = rooms[i];
    return (isWetRoom(r.name) || r.rail ? -5 : 0) + (roomArea(r.at, unitMm(lv)) < 3 ? -3 : 2) + (/коридор|прихож|холл/i.test(r.name) ? -2 : 0) + (other < 0 ? -4 : 0);
  };
  const side: 0 | 1 = score(a, b) >= score(b, a) ? 0 : 1;
  const into = rooms[side ? b : a] ?? rooms[side ? a : b];
  if (!into) return swingOf(0, side);
  const [ux, uy] = gapWay(g);
  const room = (way: number): number => {
    const e = edgesOf(into.at).filter(q => Math.abs(q.ux * uy - q.uy * ux) < 0.1).sort((p, q) => Math.abs(offOf(p, g.x, g.y)) - Math.abs(offOf(q, g.x, g.y)))[0];
    if (!e) return 0;
    const t = alongOf(e, g.x, g.y);
    return (e.ux * ux + e.uy * uy) * way > 0 ? e.len - t : t;
  };
  return swingOf(room(-1) <= room(1) ? 0 : 1, side);
}

export type Lack =
  | { k: 'out' | 'ceil' | 'north' }
  | { k: 'tall' | 'swing'; ids: string[] }
  | { k: 'size' | 'way'; ids: string[] }
  | { k: 'clash'; id: string; sides: number[]; off: number }
  | { k: 'area'; id: string; said: number; got: number }
  | { k: 'over'; id: string; other: string; off: number };

const covered = (e: Edge, others: Edge[], reach: number): boolean => others.some(q => {
  if (facing(e, q) > -0.98) return false;
  const [a, b] = [alongOf(e, q.x, q.y), alongOf(e, q.x + q.ux * q.len, q.y + q.uy * q.len)].sort((x, y) => x - y);
  const off = offOf(e, q.x + (q.ux * q.len) / 2, q.y + (q.uy * q.len) / 2);
  return a <= 1 && b >= e.len - 1 && off > -1 && off <= reach;
});

export function hasOuter(lv: PlanLevel): boolean {
  const all = (lv.rooms ?? []).map(r => edgesOf(r.at));
  return all.some((own, i) => !lv.rooms?.[i].rail && own.some(e => !covered(e, all.flatMap((q, k) => (k === i ? [] : q)), wallReach(lv))));
}

function deepIn(a: PlanRoom, b: PlanRoom): number {
  const spots = (at: number[]): V[] => {
    const v = vecs(at);
    return v.flatMap(([dx, dy], i): V[] => [0, 0.25, 0.5, 0.75].map(t => [at[i * 2] + dx * t, at[i * 2 + 1] + dy * t]));
  };
  const deep = (p: PlanRoom, q: PlanRoom): number => {
    const edges = edgesOf(q.at);
    return Math.max(0, ...spots(p.at).filter(([x, y]) => insideRoom(q.at, x, y)).map(([x, y]) => Math.min(...edges.map(e => {
      const t = Math.min(e.len, Math.max(0, alongOf(e, x, y)));
      return Math.hypot(x - e.x - e.ux * t, y - e.y - e.uy * t);
    }))));
  };
  return Math.max(deep(a, b), deep(b, a));
}

export function apartOf(lv: PlanLevel): string[] {
  const rooms = lv.rooms ?? [];
  const part = rooms.map((_r, i) => i);
  (lv.gaps ?? []).filter(g => g.k === 'door').forEach(g => {
    const [one, two] = gapFaces(lv, g);
    if (!two) return;
    const [a, b] = [part[one.room], part[two.room]];
    part.forEach((p, i) => { if (p === b) part[i] = a; });
  });
  const size = (p: number): number => rooms.reduce((s, r, i) => s + (part[i] === p ? roomArea(r.at, 1) : 0), 0);
  const main = part.reduce((m, p) => (size(p) > size(m) ? p : m), 0);
  return rooms.filter((_r, i) => part[i] !== main).map(r => r.id);
}

export function lacksOf(lv: PlanLevel): Lack[] {
  const mm = unitMm(lv);
  const rooms = lv.rooms ?? [];
  if (!mm || !rooms.length) return [];
  const gaps = (lv.gaps ?? []).filter(g => gapFaces(lv, g).length);
  const out: Lack[] = [];
  rooms.forEach((r, i) => {
    const s = r.sz && solveSides(r.at, r.sz, mm);
    if (s && s.off > SIZE_TOL) out.push({ k: 'clash', id: r.id, sides: s.sides, off: s.off });
    const got = roomArea(r.at, mm);
    const slack = 0.05 + (sidesOf(r.at, mm).reduce((a, b) => a + b, 0) / 2e3) * (SIZE_TOL / 1e3);
    if (r.area && Math.abs(r.area - got) > slack) out.push({ k: 'area', id: r.id, said: r.area, got });
    rooms.slice(i + 1).forEach(q => {
      const deep = deepIn(r, q) * mm;
      if (deep > SIZE_TOL) out.push({ k: 'over', id: r.id, other: q.id, off: deep });
    });
  });
  const apart = apartOf(lv);
  if (apart.length) out.push({ k: 'way', ids: apart });
  const rough = rooms.filter(r => !isSized(r)).map(r => r.id);
  if (rough.length) out.push({ k: 'size', ids: rough });
  if (!lv.out && hasOuter(lv)) out.push({ k: 'out' });
  if (lv.ceil === CEIL_DEF && !lv.ceilOk) out.push({ k: 'ceil' });
  const low = gaps.filter(g => !isTall(g)).map(g => g.id);
  if (low.length) out.push({ k: 'tall', ids: low });
  const shut = gaps.filter(g => g.k === 'door' && g.o === undefined).map(g => g.id);
  if (shut.length) out.push({ k: 'swing', ids: shut });
  if (lv.north === undefined && gaps.some(g => g.k === 'win')) out.push({ k: 'north' });
  return out;
}

export const canGuess = (k: Lack['k']): boolean => k === 'out' || k === 'ceil' || k === 'tall' || k === 'swing' || k === 'size';

export function guess(lv: PlanLevel, k: Lack['k']): PlanLevel {
  if (k === 'out') return { ...lv, out: OUT_TYP };
  if (k === 'ceil') return { ...lv, ceilOk: true };
  if (k === 'size') {
    const mm = unitMm(lv);
    return { ...lv, rooms: (lv.rooms ?? []).map(r => (isSized(r) ? r : { ...r, sz: sidesOf(r.at, mm).map((v, i) => r.sz?.[i] || Math.round(v)) })) };
  }
  if (k !== 'tall' && k !== 'swing') return lv;
  return {
    ...lv,
    gaps: (lv.gaps ?? []).map(g => {
      if (k === 'swing') return g.k === 'door' && g.o === undefined ? { ...g, o: typicalSwing(lv, g) } : g;
      return g.k === 'door' ? { ...g, h: g.h ?? DOOR_H } : { ...g, h: g.h ?? WIN_H, b: g.b ?? WIN_LOW };
    })
  };
}
