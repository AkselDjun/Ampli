import type { Line } from './types';
import type { FloorKind, GapKind, ItemKind, PlanLevel, PlanMark, SitePlan, Swing, WallKind } from './planpoints';
import type { P2, Shell } from './flatwalls';
import type { Edge } from './roomplan';
import type { WallView } from './wallview';
import { alongOf, edgesOf, facing, gapFaces, gapSpan, gapWay, insideRoom, isTall, offOf, roomArea, spotOn, wallReach } from './roomplan';
import { shellOf } from './flatwalls';
import { floorOf, wallOf } from './flatlook';
import { PANEL_H, isRoute, planRoutes, pointH, wayOf } from './floorplan';
import { roomViews } from './wallview';
import { unitMm } from './planscale';
import { typicalSwing } from './plansize';
import { isWetRoom } from './wet';

export type V2 = [number, number];
export type V3 = [number, number, number];

export interface Hole3 {
  id: string;
  k: GapKind;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface Cut3 {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  n: number;
  lines: string[];
}

export interface Wall3 {
  room: number;
  no: number;
  a: V2;
  dir: V2;
  n: V2;
  len: number;
  thick: number;
  out: boolean;
  high: number;
  holes: Hole3[];
  cuts: Cut3[];
}

export interface Room3 {
  id: string;
  name: string;
  at: V2[];
  area: number;
  mid: V2;
  wet: boolean;
  h: number;
  rail: number;
  floor: FloorKind;
  paint: WallKind;
}

export interface Gap3 {
  id: string;
  k: GapKind;
  at: V2;
  n: V2;
  w: number;
  deep: number;
  y0: number;
  y1: number;
  o?: Swing;
  far: boolean;
  hinge: 0 | 1;
  rooms: [number, number];
  wall: number;
  out: boolean;
  exact: boolean;
}

export interface Face3 {
  a: V2;
  n: V2;
  len: number;
  y0: number;
  y1: number;
  wall: number;
  out: boolean;
  holes: Omit<Hole3, 'k'>[];
}

export interface Item3 {
  id: string;
  k: ItemKind;
  room: number;
  at: V2;
  w: number;
  d: number;
  h: number;
  a: number;
}

export interface Mark3 {
  id: string;
  k: PlanMark | 'panel' | 'box';
  line: string;
  n: number;
  t?: string;
  h: number;
  room: number;
  wall: number;
  at: V3;
}

export interface Cable3 {
  line: string;
  wall: number;
  pts: V3[];
}

export interface Pass3 {
  at: V2;
  dir: V2;
  half: number;
  deep: number;
  thick: number;
  rooms: number[];
}

export interface Flat3 {
  h: number;
  rooms: Room3[];
  walls: Wall3[];
  marks: Mark3[];
  cables: Cable3[];
  passes: Pass3[];
  risers: V2[];
  size: V2;
  top: number;
  gaps: Gap3[];
  shell: Shell;
  open: Shell;
  owners: number[];
  skins: Face3[];
  items: Item3[];
  north?: number;
  mid: V2;
  unit: number;
}

const M = 1000;
const OUTER = 0.2;
const THIN = 0.06;
const SEAM = 0.1;
const RAIL_THICK = 0.1;
const SLIT = 0.06;
export const CUT_H = 1.25;
const PASS_MORE = 0.45;
const DEEP_MAX = 1.2;
const CEIL_GAP = 0.03;
const WALL_GAP = 0.08;
const FAN = 0.014;
const NEAR_W = 0.05;

export function middleOf(at: V2[]): V2 {
  const flat = at.flat();
  const xs = at.map(p => p[0]);
  const ys = at.map(p => p[1]);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const [w, d] = [Math.max(...xs) - x0, Math.max(...ys) - y0];
  let best: V2 = at[0];
  let far = -1;
  const look = (cx: number, cy: number, step: number): void => {
    for (let i = -6; i <= 6; i++) {
      for (let j = -6; j <= 6; j++) {
        const [x, y] = [cx + (i * step * w) / 12, cy + (j * step * d) / 12];
        if (!insideRoom(flat, x, y)) continue;
        const off = awayFrom(at, x, y) - Math.hypot(x - x0 - w / 2, y - y0 - d / 2) * 0.02;
        if (off > far) {
          far = off;
          best = [x, y];
        }
      }
    }
  };
  look(x0 + w / 2, y0 + d / 2, 1);
  look(best[0], best[1], 0.15);
  return best;
}

export function awayFrom(at: V2[], x: number, y: number): number {
  return Math.min(...at.map((p, i) => {
    const q = at[(i + 1) % at.length];
    const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
    const t = Math.min(1, Math.max(0, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - p[0] - dx * t, y - p[1] - dy * t);
  }));
}

function thickOf(e: Edge, others: Edge[], reach: number, mm: number): number {
  let best = Infinity;
  others.forEach(q => {
    if (facing(e, q) > -0.98) return;
    const [a, b] = [alongOf(e, q.x, q.y), alongOf(e, q.x + q.ux * q.len, q.y + q.uy * q.len)].sort((x, y) => x - y);
    if ((Math.min(b, e.len) - Math.max(a, 0)) * mm < SEAM * M) return;
    const off = offOf(e, q.x + (q.ux * q.len) / 2, q.y + (q.uy * q.len) / 2);
    if (off > -1 && off <= reach) best = Math.min(best, Math.max(0, off));
  });
  return best;
}

function outward(shell: Shell, at: V2, n: V2): number {
  const hits = shell.skins.filter(s => !s.step).flatMap(s => {
    const down = n[0] * s.n[0] + n[1] * s.n[1];
    if (down < 0.5) return [];
    const t = ((s.a[0] - at[0]) * s.n[0] + (s.a[1] - at[1]) * s.n[1]) / down;
    const [x, y] = [at[0] + n[0] * t, at[1] + n[1] * t];
    const [dx, dy] = [s.b[0] - s.a[0], s.b[1] - s.a[1]];
    const k = ((x - s.a[0]) * dx + (y - s.a[1]) * dy) / (dx * dx + dy * dy);
    return t > 0 && k > -0.001 && k < 1.001 ? [t] : [];
  });
  return hits.length ? Math.min(...hits) : OUTER;
}

export const wallSpot = (w: Pick<Wall3, 'a' | 'dir' | 'n'>, x: number, y: number, off = 0): V3 => [w.a[0] + w.dir[0] * x + w.n[0] * off, y, w.a[1] + w.dir[1] * x + w.n[1] * off];

export const itemsOf = (flat: Pick<Flat3, 'rooms' | 'mid' | 'unit'>, lv: PlanLevel): Item3[] => (lv.items ?? []).map((q): Item3 => {
  const at: V2 = [(q.x - flat.mid[0]) * flat.unit, (q.y - flat.mid[1]) * flat.unit];
  return { id: q.id, k: q.k, room: flat.rooms.findIndex(r => insideRoom(r.at.flat(), ...at)), at, w: q.w / M, d: q.d / M, h: q.h / M, a: ((q.a ?? 0) * Math.PI) / 180 };
});

let last: { plan: SitePlan; i: number; lines: Line[]; flat: Flat3 } | null = null;

const equal = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);
const alike = <T extends object>(a: T, b: T, but: keyof T): boolean => [...new Set([...Object.keys(a), ...Object.keys(b)] as (keyof T)[])].every(k => k === but || equal(a[k], b[k]));

export function flatFor(plan: SitePlan, i: number, lines: Line[]): Flat3 | null {
  const lv = plan.levels[i];
  if (last && lv && last.i === i && last.lines === lines && last.plan.levels.length === plan.levels.length && alike(last.plan, plan, 'levels')
    && plan.levels.every((q, k) => (k === i ? alike(q, last?.plan.levels[k] ?? q, 'items') : equal(q, last?.plan.levels[k])))) {
    const flat = { ...last.flat, items: itemsOf(last.flat, lv) };
    last = { plan, i, lines, flat };
    return flat;
  }
  const flat = flatOf(plan, i, lines);
  last = flat && { plan, i, lines, flat };
  return flat;
}

export function flatOf(plan: SitePlan, i: number, lines: Line[]): Flat3 | null {
  const lv: PlanLevel | undefined = plan.levels[i];
  const mm = lv ? unitMm(lv) : 0;
  if (!lv?.rooms?.length || !(mm > 0)) return null;
  const xs = lv.rooms.flatMap(r => r.at.filter((_v, k) => k % 2 === 0));
  const ys = lv.rooms.flatMap(r => r.at.filter((_v, k) => k % 2 === 1));
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const put = (x: number, y: number): V2 => [((x - (x0 + x1) / 2) * mm) / M, ((y - (y0 + y1) / 2) * mm) / M];
  const h = lv.ceil / M;
  const views = roomViews(plan, i, lines);
  const routes = planRoutes(plan, lines);
  const reach = wallReach(lv);
  const edges = lv.rooms.map(r => edgesOf(r.at));

  const rooms = lv.rooms.map((r): Room3 => {
    const at = Array.from({ length: r.at.length / 2 }, (_x, k) => put(r.at[k * 2], r.at[k * 2 + 1]));
    const wet = isWetRoom(r.name);
    return { id: r.id, name: r.name, at, area: roomArea(r.at, mm), mid: middleOf(at), wet, h: (r.ceil ?? lv.ceil) / M, rail: (r.rail ?? 0) / M, floor: r.f ?? floorOf(r.name), paint: r.c ?? wallOf(r.name) };
  });

  const top = Math.max(h, ...rooms.map(r => r.h));
  const walls: Wall3[] = [];
  const seen: { room: number; view: WallView; at: number }[] = [];
  views.rooms.forEach((r, room) => r.walls.forEach(v => {
    const e = v.edge;
    const dir: V2 = [-e.ny, e.nx];
    const ends = [put(e.x, e.y), put(e.x + e.ux * e.len, e.y + e.uy * e.len)].sort((p, q) => p[0] * dir[0] + p[1] * dir[1] - q[0] * dir[0] - q[1] * dir[1]);
    const t = thickOf(e, edges.flatMap((es, k) => (k === room ? [] : es)), reach, mm);
    seen.push({ room, view: v, at: walls.length });
    walls.push({
      room, no: v.no, a: ends[0], dir, n: [-e.nx, -e.ny], len: v.len / M,
      thick: t === Infinity ? OUTER : Math.max(THIN, (t * mm) / M), out: t === Infinity, high: t === Infinity && rooms[room].rail ? rooms[room].rail : top,
      holes: v.gaps.map(g => ({ id: g.id, k: g.k, x0: g.x / M, x1: (g.x + g.w) / M, y0: g.low / M, y1: g.top / M })),
      cuts: v.cuts.map(c => ({ x0: c.x1 / M, y0: c.h1 / M, x1: c.x2 / M, y1: c.h2 / M, n: c.n, lines: c.lines }))
    });
  }));

  const spots = new Map(seen.flatMap(s => s.view.marks.map(m => [m.id, { wall: s.at, room: s.room, x: m.x / M }] as const)));
  const inRoom = (x: number, y: number): number => (lv.rooms ?? []).findIndex(r => insideRoom(r.at, x, y));
  const marks: Mark3[] = [];
  const cables: Cable3[] = [];
  const add = (id: string, k: Mark3['k'], line: string, x: number, y: number, high: number, n: number, t?: string): Mark3 => {
    const s = spots.get(id);
    const [px, pz] = put(x, y);
    const m: Mark3 = { id, k, line, n, h: high, room: s ? s.room : inRoom(x, y), wall: s ? s.wall : -1, at: s ? wallSpot(walls[s.wall], s.x, high) : [px, high, pz], ...(t?.trim() ? { t: t.trim() } : {}) };
    marks.push(m);
    return m;
  };
  const byId = new Map(lines.map(l => [l.id, l]));
  const levelOf = (l: Line): number => {
    const way = wayOf(plan, l);
    return way === 'floor' ? CEIL_GAP / 2 : way === 'wall' ? h - WALL_GAP : h - CEIL_GAP;
  };
  const drop = (m: Mark3, l: Line, x: number, y: number, side = 0): void => {
    const from = levelOf(l);
    const [px, pz] = put(x, y);
    if (m.wall < 0) {
      if (Math.abs(m.h - from) > NEAR_W) cables.push({ line: l.id, wall: -1, pts: [[px, from, pz], [px, m.h, pz]] });
      return;
    }
    const w = walls[m.wall];
    const top = wallSpot(w, (spots.get(m.id)?.x ?? 0) + side, from, CEIL_GAP / 2);
    if (Math.hypot(top[0] - px, top[2] - pz) > NEAR_W) cables.push({ line: l.id, wall: -1, pts: [[px, from, pz], top] });
    cables.push({ line: l.id, wall: m.wall, pts: [top, [top[0], m.h, top[2]]] });
  };

  lv.pts.forEach(p => {
    const l = byId.get(p.line);
    if (!l) return;
    const high = pointH(p);
    const m = add(p.id, p.k, l.id, p.x, p.y, high === null ? h : Math.min(h, high / M), p.n ?? 1, p.t);
    if (high !== null && isRoute(routes.get(l.id))) drop(m, l, p.x, p.y);
  });
  const homeOf = (l: Line): string => (!l.feed && l.board && byId.get(l.board)?.feed ? l.board : '');
  lv.panels.forEach(q => {
    if (q.board && !byId.has(q.board)) return;
    const m = add('panel:' + q.board, 'panel', q.board, q.x, q.y, Math.min(h, (q.h ?? PANEL_H) / M), 1);
    const own = lines.filter(l => isRoute(routes.get(l.id)) && (homeOf(l) === q.board || l.id === q.board));
    own.forEach((l, k) => drop(m, l, q.x, q.y, (k - (own.length - 1) / 2) * FAN));
  });
  lines.forEach(l => {
    const r = routes.get(l.id);
    if (!isRoute(r)) return;
    const y = levelOf(l);
    if (r.box?.lv === i) add('box:' + l.id, 'box', l.id, r.box.x, r.box.y, y, 1);
    r.legs.filter(g => g.lv === i).forEach(g => {
      const pts = Array.from({ length: g.pts.length / 2 }, (_x, k): V3 => {
        const [x, z] = put(g.pts[k * 2], g.pts[k * 2 + 1]);
        return [x, y, z];
      }).filter((p, k, all) => !k || Math.hypot(p[0] - all[k - 1][0], p[2] - all[k - 1][2]) > 0.001);
      if (pts.length > 1) cables.push({ line: l.id, wall: -1, pts });
    });
  });

  const owners = edges.flatMap((es, room) => es.map(e => seen.find(s => s.room === room && s.view.edge.x === e.x && s.view.edge.y === e.y && facing(s.view.edge, e) > 0.999)?.at ?? -1));
  const base = (lv.out ?? OUTER * M) / M;
  let own = 0;
  const sides = edges.map((es, room) => es.map(() => {
    const w = walls[owners[own++]];
    const low = w.out && rooms[room].rail > 0;
    return { thick: low ? RAIL_THICK : w.out ? base : Math.max(base, w.thick), low, ext: w.out };
  }));
  const shapes = rooms.map((r): P2[] => r.at);
  const shell = shellOf(shapes, sides);
  const gaps = (lv.gaps ?? []).flatMap((g): Gap3[] => {
    const [one, two] = gapFaces(lv, g);
    if (!one) return [];
    const e = one.edge;
    const wall = seen.findIndex(s => s.room === one.room && s.view.edge.x === e.x && s.view.edge.y === e.y && facing(s.view.edge, e) > 0.999);
    if (wall < 0) return [];
    const at = put(...spotOn(e, alongOf(e, g.x, g.y)));
    const n: V2 = [e.nx, e.ny];
    const far = two ? Math.abs(offOf(e, g.x, g.y) + offOf(two.edge, g.x, g.y)) * mm / M : outward(shell, at, n);
    const deep = two || far <= DEEP_MAX ? far : walls[wall].thick;
    const [low, high] = gapSpan(g, lv.ceil);
    const [ux, uy] = gapWay(g);
    const plus = -uy * n[0] + ux * n[1] > 0;
    const swing = g.o ?? (g.k === 'door' && (two || rooms[one.room].rail) ? typicalSwing(lv, g) : undefined);
    const o = swing || undefined;
    const right = n[1] * ux - n[0] * uy > 0;
    return [{
      id: g.id, k: g.k, at, n, w: (g.w * mm) / M, deep: Math.max(SLIT, deep), y0: low / M, y1: high / M,
      ...(swing === undefined ? {} : { o: swing }), far: o ? (o > 2) !== plus : false, hinge: (o ? ((o - 1) % 2 === 1) !== right : false) ? 0 : 1,
      rooms: [one.room, two?.room ?? -1], wall, out: !two, exact: isTall(g)
    }];
  });
  const passes = gaps.filter(g => g.k === 'door' && !g.out).map((g): Pass3 => ({
    at: [g.at[0] + (g.n[0] * g.deep) / 2, g.at[1] + (g.n[1] * g.deep) / 2], dir: [g.n[1], -g.n[0]], half: g.w / 2,
    deep: g.deep / 2 + PASS_MORE, thick: g.deep / 2, rooms: g.rooms
  }));
  const slots = gaps.filter(g => g.y0 < CUT_H && g.y1 > CUT_H).map((g): P2[] => {
    const [rx, rz] = [g.n[1] * g.w / 2, -g.n[0] * g.w / 2];
    const [dx, dz] = [g.n[0] * g.deep, g.n[1] * g.deep];
    return [[g.at[0] - rx, g.at[1] - rz], [g.at[0] + rx, g.at[1] + rz], [g.at[0] + rx + dx, g.at[1] + rz + dz], [g.at[0] - rx + dx, g.at[1] - rz + dz]];
  });
  const skins = shell.skins.map((s): Face3 => {
    const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    const wall = owners[s.owner];
    const y1 = s.low ? walls[wall].high : top;
    const holes = s.step ? [] : gaps.filter(g => g.out && g.n[0] * s.n[0] + g.n[1] * s.n[1] > 0.99).flatMap(g => {
      const [px, pz] = [g.at[0] + g.n[0] * g.deep - s.b[0], g.at[1] + g.n[1] * g.deep - s.b[1]];
      if (Math.abs(px * s.n[0] + pz * s.n[1]) > 0.03) return [];
      const x = px * s.n[1] - pz * s.n[0];
      return x + g.w / 2 < 0.001 || x - g.w / 2 > len - 0.001 ? [] : [{ id: g.id, x0: Math.max(0, x - g.w / 2), x1: Math.min(len, x + g.w / 2), y0: g.y0, y1: g.y1 }];
    });
    return { a: s.b, n: s.n, len, y0: s.step ? Math.min(...walls.filter(w => w.high < top).map(w => w.high)) : 0, y1, wall, out: walls[wall].out, holes };
  });
  const flat: Flat3 = { top, gaps, shell, open: slots.length ? shellOf(shapes, sides, slots) : shell, owners, skins, items: [], ...(lv.north === undefined ? {} : { north: (lv.north * Math.PI) / 180 }), mid: [(x0 + x1) / 2, (y0 + y1) / 2], unit: mm / M,
    h, rooms, walls, marks, cables, passes, risers: lv.riser ? [put(...lv.riser)] : [], size: [((x1 - x0) * mm) / M, ((y1 - y0) * mm) / M] };
  return { ...flat, items: itemsOf(flat, lv) };
}
