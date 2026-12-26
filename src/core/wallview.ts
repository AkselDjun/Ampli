import type { Line } from './types';
import type { GapKind, PlanLevel, PlanMark, PlanPoint, SitePlan } from './planpoints';
import type { Edge } from './roomplan';
import { alongOf, edgesOf, facing, gapFaces, insideRoom, offOf, gapSpan, isTall, signed } from './roomplan';
import type { Route } from './floorplan';
import { PANEL_H, isRoute, planRoutes, pointH, wayOf } from './floorplan';
import { unitMm } from './planscale';
import { has } from './calc';

const NEAR_IN = 700;
const NEAR_OUT = 300;
const BOX_NEAR = 150;
const ONE_CUT = 60;
const ON = 0.3;

export interface WallMark {
  id: string;
  k: PlanMark | 'panel' | 'box';
  line: string;
  x: number;
  h: number;
  n: number;
  t?: string;
}

export interface WallCut {
  x1: number;
  h1: number;
  x2: number;
  h2: number;
  n: number;
  lines: string[];
  over?: GapKind;
}

export interface WallHole {
  id: string;
  k: GapKind;
  x: number;
  w: number;
  low: number;
  top: number;
  own?: true;
}

export interface WallView {
  no: number;
  edge: Edge;
  len: number;
  ceil: number;
  marks: WallMark[];
  gaps: WallHole[];
  cuts: WallCut[];
}

export interface RoomView {
  id: string;
  name: string;
  at: number[];
  walls: WallView[];
}

export interface RoomViews {
  rooms: RoomView[];
  away: PlanPoint[];
}

const SIDES = ['справа', 'внизу справа', 'внизу', 'внизу слева', 'слева', 'вверху слева', 'вверху', 'вверху справа'];

export const wallName = (w: Pick<WallView, 'edge'>): string => SIDES[(Math.round(Math.atan2(w.edge.ny, w.edge.nx) / (Math.PI / 4)) + 8) % 8] + ' на плане';

export const isBare = (w: WallView): boolean => !w.marks.length && !w.cuts.length;

export function clockwise(at: number[]): Edge[] {
  const all = signed(at) > 0 ? edgesOf(at) : edgesOf(at).reverse();
  const top = all.reduce((best, e, i) => (e.ny < all[best].ny - 1e-6 || (Math.abs(e.ny - all[best].ny) < 1e-6 && e.y < all[best].y) ? i : best), 0);
  return [...all.slice(top), ...all.slice(0, top)];
}

const away = (e: Edge, x: number, y: number): number => {
  const t = alongOf(e, x, y);
  return Math.hypot(offOf(e, x, y), t - Math.min(e.len, Math.max(0, t)));
};

function sharedPart(e: Edge, x1: number, y1: number, x2: number, y2: number): [number, number] | null {
  if (Math.abs(offOf(e, x1, y1)) >= ON || Math.abs(offOf(e, x2, y2)) >= ON) return null;
  const [t1, t2] = [alongOf(e, x1, y1), alongOf(e, x2, y2)];
  const at = (t: number): number => (t - t1) / (t2 - t1);
  if (Math.abs(t2 - t1) < ON) return null;
  const [p, q] = [at(0), at(e.len)].sort((a, b) => a - b);
  const [from, to] = [Math.max(0, p), Math.min(1, q)];
  return (to - from) * Math.abs(t2 - t1) >= ON ? [from, to] : null;
}

interface Face {
  room: number;
  view: WallView;
  mm: number;
}

const placeOn = (f: Face, x: number, y: number): number => {
  const { edge: e, len } = f.view;
  const t = Math.min(e.len, Math.max(0, alongOf(e, x, y))) * f.mm;
  return e.uy * e.nx - e.ux * e.ny > 0 ? t : len - t;
};

function legsAt(r: Route, i: number, x: number, y: number): number {
  const hit = (a: number, b: number): boolean => Math.abs(a - x) < 0.05 && Math.abs(b - y) < 0.05;
  return r.legs.filter(g => g.lv === i && (hit(g.pts[0], g.pts[1]) || hit(g.pts[g.pts.length - 2], g.pts[g.pts.length - 1]))).length;
}

const uniq = (ids: string[]): string[] => [...new Set(ids)];

function joinDrops(cuts: WallCut[]): WallCut[] {
  const out: WallCut[] = [];
  [...cuts].sort((a, b) => a.h1 - b.h1 || a.x1 - b.x1).forEach(c => {
    const last = out[out.length - 1];
    if (!last || last.h1 !== c.h1 || c.x1 - last.x1 > ONE_CUT) {
      out.push(c);
      return;
    }
    last.h2 = c.h1 ? Math.min(last.h2, c.h2) : Math.max(last.h2, c.h2);
    last.n += c.n;
    last.lines = uniq([...last.lines, ...c.lines]);
  });
  return out.sort((a, b) => a.x1 - b.x1);
}

function joinRuns(runs: { a: number; b: number; line: string }[], h: number): WallCut[] {
  const stops = [...new Set(runs.flatMap(r => [r.a, r.b]))].sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1] > 1);
  const out: WallCut[] = [];
  stops.slice(1).forEach((b, i) => {
    const a = stops[i];
    const mid = (a + b) / 2;
    const over = runs.filter(r => r.a < mid && r.b > mid);
    if (!over.length) return;
    const lines = uniq(over.map(r => r.line));
    const last = out[out.length - 1];
    if (last && last.x2 === a && last.n === over.length && last.lines.join() === lines.join()) last.x2 = b;
    else out.push({ x1: a, h1: h, x2: b, h2: h, n: over.length, lines });
  });
  return out;
}

export function roomViews(plan: SitePlan, i: number, lines: Line[]): RoomViews {
  const lv: PlanLevel | undefined = plan.levels[i];
  const mm = lv ? unitMm(lv) : 0;
  if (!lv || !mm) return { rooms: [], away: [] };
  const byId = new Map(lines.map(l => [l.id, l]));
  const routes = planRoutes(plan, lines);
  const held = (lv.gaps ?? []).map(g => ({ g, on: gapFaces(lv, g) }));
  const rooms = (lv.rooms ?? []).map((r): RoomView => ({
    id: r.id,
    name: r.name,
    at: r.at,
    walls: clockwise(r.at).map((edge, k) => ({ no: k + 1, edge, len: edge.len * mm, ceil: lv.ceil, marks: [], gaps: [], cuts: [] }))
  }));
  const faces: Face[] = rooms.flatMap((r, room) => r.walls.map(view => ({ room, view, mm })));
  faces.forEach(f => {
    f.view.gaps = held.filter(q => q.on.some(o => o.room === f.room && o.edge.x === f.view.edge.x && o.edge.y === f.view.edge.y && facing(o.edge, f.view.edge) > 0.999)).map(({ g }) => {
      const mid = placeOn(f, g.x, g.y);
      const half = (g.w * mm) / 2;
      const x = Math.max(0, mid - half);
      const [low, top] = gapSpan(g, lv.ceil);
      return { id: g.id, k: g.k, x, w: Math.min(f.view.len, mid + half) - x, low, top, ...(isTall(g) ? { own: true as const } : {}) };
    }).sort((a, b) => a.x - b.x);
  });
  const faceOf = (x: number, y: number, inner = NEAR_IN, outer = NEAR_OUT): Face | undefined => {
    const home = rooms.findIndex(r => insideRoom(r.at, x, y));
    const best = faces.filter(f => home < 0 || f.room === home).map(f => ({ f, d: away(f.view.edge, x, y) * mm })).sort((a, b) => a.d - b.d)[0];
    return best && best.d <= (home < 0 ? outer : inner) + 1e-6 ? best.f : undefined;
  };
  const drops = new Map<Face, WallCut[]>();
  const drop = (f: Face, x: number, h: number, l: Line, n = 1): void => {
    if (has(l, 'cab')) return;
    const from = wayOf(plan, l) === 'floor' ? 0 : lv.ceil;
    if (from !== h) drops.set(f, [...(drops.get(f) ?? []), { x1: x, h1: from, x2: x, h2: h, n, lines: [l.id] }]);
  };

  const far: PlanPoint[] = [];
  lv.pts.forEach(p => {
    const l = byId.get(p.line);
    const high = pointH(p);
    if (!l || high === null) return;
    const h = Math.min(high, lv.ceil);
    const f = faceOf(p.x, p.y);
    if (!f) {
      far.push(p);
      return;
    }
    const x = placeOn(f, p.x, p.y);
    const r = routes.get(l.id);
    f.view.marks.push({ id: p.id, k: p.k, line: l.id, x, h, n: p.n ?? 1, ...(p.t?.trim() ? { t: p.t.trim() } : {}) });
    drop(f, x, h, l, plan.loops?.includes(l.id) && isRoute(r) ? Math.max(1, legsAt(r, i, p.x, p.y)) : 1);
  });

  const homeOf = (l: Line): string => (!l.feed && l.board && byId.get(l.board)?.feed ? l.board : '');
  lv.panels.forEach(q => {
    const f = faceOf(q.x, q.y);
    if (!f || (q.board && !byId.has(q.board))) return;
    const x = placeOn(f, q.x, q.y);
    const h = Math.min(q.h ?? PANEL_H, lv.ceil);
    f.view.marks.push({ id: 'panel:' + q.board, k: 'panel', line: q.board, x, h, n: 1 });
    lines.filter(l => isRoute(routes.get(l.id)) && (homeOf(l) === q.board || l.id === q.board)).forEach(l => drop(f, x, h, l));
  });

  const runs = new Map<Face, { a: number; b: number; line: string }[]>();
  lines.forEach(l => {
    const r = routes.get(l.id);
    if (!isRoute(r)) return;
    if (r.box?.lv === i && wayOf(plan, l) !== 'floor') {
      const f = faceOf(r.box.x, r.box.y, BOX_NEAR, BOX_NEAR);
      if (f) f.view.marks.push({ id: 'box:' + l.id, k: 'box', line: l.id, x: placeOn(f, r.box.x, r.box.y), h: lv.ceil, n: 1 });
    }
    if (wayOf(plan, l) !== 'wall' || has(l, 'cab')) return;
    r.legs.filter(g => g.lv === i).forEach(g => {
      for (let k = 2; k < g.pts.length; k += 2) {
        const [x1, y1, x2, y2] = g.pts.slice(k - 2, k + 2);
        if (Math.hypot(x2 - x1, y2 - y1) < ON) continue;
        let open: [number, number][] = [[0, 1]];
        faces.forEach(f => {
          const on = sharedPart(f.view.edge, x1, y1, x2, y2);
          if (!on) return;
          open.forEach(([s, t]) => {
            const [from, to] = [Math.max(s, on[0]), Math.min(t, on[1])];
            if (to <= from) return;
            const at = (k: number): number => placeOn(f, x1 + (x2 - x1) * k, y1 + (y2 - y1) * k);
            const [a, b] = [at(from), at(to)].sort((p, q) => p - q);
            runs.set(f, [...(runs.get(f) ?? []), { a, b, line: l.id }]);
          });
          open = open.flatMap(([s, t]): [number, number][] => (on[1] <= s || on[0] >= t ? [[s, t]] : [[s, Math.max(s, on[0])], [Math.min(t, on[1]), t]])).filter(([s, t]) => t - s > 1e-6);
        });
      }
    });
  });

  faces.forEach(f => {
    const down = joinDrops(drops.get(f) ?? []).map(c => {
      const hole = c.h1 ? f.view.gaps.find(g => c.x1 > g.x && c.x1 < g.x + g.w && c.h2 < g.top) : undefined;
      return hole ? { ...c, over: hole.k } : c;
    });
    f.view.cuts = [...joinRuns(runs.get(f) ?? [], lv.ceil), ...down];
    f.view.marks.sort((a, b) => a.x - b.x || a.h - b.h);
  });
  return { rooms, away: far };
}

export function stagger(xs: number[], gap: number, rows: number): number[] {
  const free: number[] = Array.from({ length: rows }, () => -Infinity);
  return xs.map(x => {
    const open = free.findIndex(v => v <= x);
    const row = open >= 0 ? open : free.indexOf(Math.min(...free));
    free[row] = x + gap;
    return row;
  });
}

export function spread(ys: number[], gap: number): number[] {
  return ys.reduce<number[]>((out, y) => [...out, out.length ? Math.max(y, out[out.length - 1] + gap) : y], []);
}

export const guessedHoles = (w: WallView[]): boolean => w.some(v => v.gaps.some(g => !g.own));

export const drawnRooms = (v: RoomViews): RoomView[] => v.rooms.filter(r => r.walls.some(w => !isBare(w)));

export const hasDrawings = (plan: SitePlan | undefined, lines: Line[]): boolean => !!plan && plan.levels.some((_lv, i) => drawnRooms(roomViews(plan, i, lines)).length > 0);
