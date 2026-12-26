import type { Line } from './types';
import type { GapKind, PlanLevel, PlanMark, SitePlan } from './planpoints';
import type { Edge } from './roomplan';
import type { WallView } from './wallview';
import { alongOf, edgesOf, facing, gapWay, insideRoom, offOf, roomArea, wallReach } from './roomplan';
import { PANEL_H, isRoute, planRoutes, pointH, wayOf } from './floorplan';
import { roomViews } from './wallview';
import { unitMm } from './planscale';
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
}

const M = 1000;
const OUTER = 0.2;
const THIN = 0.06;
const SEAM = 0.1;
const PASS_MORE = 0.45;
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

export const wallSpot = (w: Pick<Wall3, 'a' | 'dir' | 'n'>, x: number, y: number, off = 0): V3 => [w.a[0] + w.dir[0] * x + w.n[0] * off, y, w.a[1] + w.dir[1] * x + w.n[1] * off];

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
    return { id: r.id, name: r.name, at, area: roomArea(r.at, mm), mid: middleOf(at), wet: isWetRoom(r.name) };
  });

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
      thick: t === Infinity ? OUTER : Math.max(THIN, (t * mm) / M), out: t === Infinity,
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

  const passes = (lv.gaps ?? []).filter(g => g.k === 'door').flatMap((g): Pass3[] => {
    const own = walls.filter(w => w.holes.some(q => q.id === g.id));
    if (!own.length) return [];
    return [{ at: put(g.x, g.y), dir: gapWay(g), half: (g.w * mm) / M / 2, deep: Math.max(...own.map(w => w.thick)) + PASS_MORE, thick: Math.max(...own.map(w => w.thick)), rooms: own.map(w => w.room) }];
  });
  return { h, rooms, walls, marks, cables, passes, risers: lv.riser ? [put(...lv.riser)] : [], size: [((x1 - x0) * mm) / M, ((y1 - y0) * mm) / M] };
}
