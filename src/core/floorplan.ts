import type { Line } from './types';
import type { CableWay, PlanBox, PlanLevel, PlanMark, PlanPoint, PlanRun, SitePlan } from './planpoints';
import { CEIL_DEF, PLAN_GRID, normPlan } from './planpoints';
import { pn } from './format';
import { unitMm } from './planscale';
import { wallNet } from './wallnet';

export { unitMm };

export const PANEL_H = 1500;
export const SLAB = 300;
export const MARK_H: Record<PlanMark, number | null> = { s: 300, w: 900, o: 300, l: null };

export type RouteGap = 'points' | 'scale' | 'panel' | 'riser';

export interface Spot {
  lv: number;
  x: number;
  y: number;
}

export interface Leg {
  lv: number;
  k: 'main' | 'br';
  pts: number[];
}

export interface Route {
  len: number;
  run: PlanRun;
  box: (Spot & { own?: true }) | null;
  legs: Leg[];
  part?: true;
}

export type RouteResult = Route | { gap: RouteGap; lv?: number };

export interface LineLen {
  len: number;
  run: PlanRun;
}

export const isRoute = (r: RouteResult | undefined): r is Route => !!r && !('gap' in r);

export const blankLevel = (id: string, name: string, w: number, h: number): PlanLevel => ({
  id, name, ratio: h / w, cal: [0, 0, PLAN_GRID, 0, Math.round(w * 1000)], ceil: CEIL_DEF, panels: [], pts: [], boxes: []
});

const middle = (v: number[]): number => {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export const autoBox = (at: [number, number][]): [number, number] => [middle(at.map(p => p[0])), middle(at.map(p => p[1]))];

export const pointH = (p: Pick<PlanPoint, 'k' | 'h'>): number | null => p.h ?? MARK_H[p.k];

const metres = (mm: number): number => Math.max(0, Math.ceil(mm / 100 - 1e-6)) / 10;

const elbow = (x1: number, y1: number, x2: number, y2: number): number[] => (x1 === x2 || y1 === y2 ? [x1, y1, x2, y2] : [x1, y1, x2, y1, x2, y2]);

export const wayOf = (plan: SitePlan, l: Pick<Line, 'id' | 'type'>): CableWay => (l.type === 'light' ? 'ceil' : plan.ways?.[l.id] ?? plan.way ?? 'ceil');

interface Way {
  mm: number;
  ch: number;
  part: boolean;
  legs: { lv: number; pts: number[] }[];
}

function between(plan: SitePlan, a: Spot, b: Spot, way: CableWay): Way {
  const step = (lv: number, x1: number, y1: number, x2: number, y2: number): Way => {
    const mm = unitMm(plan.levels[lv]);
    const along = way === 'wall' ? wallNet(plan.levels[lv])?.path([x1, y1], [x2, y2]) : null;
    if (along) return { mm: along.d * mm, ch: along.d * mm, part: false, legs: [{ lv, pts: along.pts }] };
    const d = (Math.abs(x2 - x1) + Math.abs(y2 - y1)) * mm;
    return { mm: d, ch: way === 'wall' ? d : 0, part: way === 'wall', legs: [{ lv, pts: elbow(x1, y1, x2, y2) }] };
  };
  if (a.lv === b.lv) return step(a.lv, a.x, a.y, b.x, b.y);
  const floor = way === 'floor';
  const ra = plan.levels[a.lv].riser as [number, number];
  const rb = plan.levels[b.lv].riser as [number, number];
  const lo = Math.min(a.lv, b.lv);
  const hi = Math.max(a.lv, b.lv);
  const rise = plan.levels.slice(floor ? lo : lo + 1, floor ? hi : hi + 1).reduce((s, l) => s + l.ceil + SLAB, 0);
  const one = step(a.lv, a.x, a.y, ra[0], ra[1]);
  const two = step(b.lv, rb[0], rb[1], b.x, b.y);
  return { mm: one.mm + rise + two.mm, ch: one.ch + two.ch, part: one.part || two.part, legs: [...one.legs, ...two.legs] };
}

function chain(cost: number[][]): number[] {
  const n = cost.length;
  const left = new Set(Array.from({ length: n - 1 }, (_x, i) => i + 1));
  const path = [0];
  while (left.size) {
    const from = cost[path[path.length - 1]];
    const next = [...left].reduce((a, b) => (from[b] < from[a] ? b : a));
    path.push(next);
    left.delete(next);
  }
  for (let better = true; better;) {
    better = false;
    for (let i = 1; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        const tail = path[j + 1];
        const was = cost[path[i - 1]][path[i]] + (tail === undefined ? 0 : cost[path[j]][tail]);
        const now = cost[path[i - 1]][path[j]] + (tail === undefined ? 0 : cost[path[i]][tail]);
        if (now < was - 1e-6) {
          path.splice(i, j - i + 1, ...path.slice(i, j + 1).reverse());
          better = true;
        }
      }
    }
  }
  return path.slice(1);
}

export function routeOf(plan: SitePlan, lines: Line[], l: Line): RouteResult {
  if (plan.quiet?.includes(l.id)) return { gap: 'points' };
  const way = wayOf(plan, l);
  const floor = way === 'floor';
  const drop = (lv: number, h: number | null): number => (floor ? h ?? plan.levels[lv].ceil : Math.max(0, plan.levels[lv].ceil - (h ?? plan.levels[lv].ceil)));
  const panelOf = (board: string): (Spot & { h: number }) | null => {
    for (let lv = 0; lv < plan.levels.length; lv++) {
      const p = plan.levels[lv].panels.find(q => q.board === board);
      if (p) return { lv, x: p.x, y: p.y, h: p.h ?? PANEL_H };
    }
    return null;
  };
  const home = l.board && lines.some(x => x.id === l.board && x.feed) ? l.board : '';
  const from = panelOf(l.feed ? '' : home);
  const pts = l.feed ? [] : plan.levels.flatMap((lv, i) => lv.pts.filter(p => p.line === l.id).map(p => ({ p, at: { lv: i, x: p.x, y: p.y } as Spot })));
  const end = l.feed ? panelOf(l.id) : null;
  if (l.feed ? !end : !pts.length) return { gap: 'points' };
  if (!from) return { gap: 'panel' };
  const used = [...new Set([from.lv, ...(end ? [end.lv] : pts.map(q => q.at.lv))])];
  const blind = used.find(i => !unitMm(plan.levels[i]));
  if (blind !== undefined) return { gap: 'scale', lv: blind };
  const noRiser = used.length > 1 ? used.find(i => !plan.levels[i].riser) : undefined;
  if (noRiser !== undefined) return { gap: 'riser', lv: noRiser };

  const up = drop(from.lv, from.h);
  const none: PlanRun = { far: 0, br: [], s: 0, w: 0, l: 0, o: 0 };
  const legs = (w: Way, k: Leg['k']): Leg[] => w.legs.map(g => ({ ...g, k }));
  const cut = (...w: Way[]): { part?: true } => (w.some(q => q.part) ? { part: true } : {});
  if (end) {
    const w = between(plan, from, end, way);
    const down = drop(end.lv, end.h);
    return { len: metres(up + w.mm + down), run: { ...none, ch: metres(up + w.ch + down) }, box: null, legs: legs(w, 'main'), ...cut(w) };
  }
  const run: PlanRun = { ...none };
  pts.forEach(({ p }) => { run[p.k] += p.n ?? 1; });
  if (pts.length === 1) {
    const { p, at } = pts[0];
    const w = between(plan, from, at, way);
    const down = drop(at.lv, pointH(p));
    run.ch = metres(up + w.ch + down);
    return { len: metres(up + w.mm + down), run, box: null, legs: legs(w, 'main'), ...cut(w) };
  }
  if (plan.loops?.includes(l.id)) {
    const spots = [{ at: from as Spot, d: up }, ...pts.map(({ p, at }) => ({ at, d: drop(at.lv, pointH(p)) }))];
    const cost = spots.map(a => spots.map(b => between(plan, a.at, b.at, way).mm));
    let mm = 0;
    let was = 0;
    const hops = chain(cost).map(i => {
      const w = between(plan, spots[was].at, spots[i].at, way);
      mm += spots[was].d + w.mm + spots[i].d;
      was = i;
      return w;
    });
    run.ch = metres(spots.reduce((s, q) => s + q.d, 0) + hops.reduce((s, w) => s + w.ch, 0));
    return { len: metres(mm), run, box: null, legs: hops.flatMap(w => legs(w, 'main')), ...cut(...hops) };
  }
  const moved = plan.levels.flatMap((lv, i) => lv.boxes.filter(b => b.line === l.id).map((b: PlanBox) => ({ lv: i, x: b.x, y: b.y, own: true as const })))[0];
  const most = plan.levels.map((_, i) => pts.filter(q => q.at.lv === i).length);
  const lv = most.indexOf(Math.max(...most));
  const near = pts.filter(q => q.at.lv === lv).map(q => [q.at.x, q.at.y] as [number, number]);
  const door: [number, number] = from.lv === lv ? [from.x, from.y] : (plan.levels[lv].riser as [number, number]);
  const auto = (way === 'wall' ? wallNet(plan.levels[lv])?.best([door, ...near]) : null) ?? autoBox([door, ...near]);
  const open = !!moved && (moved.lv === from.lv || (!!plan.levels[moved.lv].riser && !!plan.levels[from.lv].riser));
  const box = moved && open && unitMm(plan.levels[moved.lv]) ? moved : { lv, x: auto[0], y: auto[1] };
  const main = between(plan, from, box, way);
  const ways = pts.map(({ p, at }) => {
    const w = between(plan, box, at, way);
    const down = drop(at.lv, pointH(p));
    return { p, w, down, m: metres(w.mm + down) };
  });
  const loads = ways.filter(x => x.p.k !== 'w');
  run.br = ways.map(x => x.m);
  run.far = Math.max(...(loads.length ? loads : ways).map(x => x.m));
  run.box = true;
  run.ch = metres(up + main.ch + ways.reduce((s, x) => s + x.w.ch + x.down, 0));
  return { len: metres(up + main.mm), run, box, legs: [...legs(main, 'main'), ...ways.flatMap(x => legs(x.w, 'br'))], ...cut(main, ...ways.map(x => x.w)) };
}

export const planRoutes = (plan: SitePlan | undefined, lines: Line[]): Map<string, RouteResult> =>
  new Map(plan ? lines.map(l => [l.id, routeOf(plan, lines, l)]) : []);

export const sameRun = (a: PlanRun | undefined, b: PlanRun): boolean =>
  !!a && (['far', 's', 'w', 'l', 'o', 'ch', 'box'] as const).every(k => a[k] === b[k]) && a.br.length === b.br.length && a.br.every((m, i) => m === b.br[i]);

export function planLens(was: SitePlan | undefined, now: SitePlan | undefined, lines: Line[]): Record<string, LineLen | null> {
  const out: Record<string, LineLen | null> = {};
  const before = planRoutes(was, lines);
  const ids = new Set(lines.map(l => l.id));
  const after = planRoutes(now && normPlan(now, id => (typeof id === 'string' && ids.has(id) ? id : undefined)), lines);
  lines.forEach(l => {
    const r = after.get(l.id);
    if (!isRoute(r)) {
      if (l.byPlan && isRoute(before.get(l.id))) out[l.id] = null;
      return;
    }
    if (!l.byPlan && !l.lenTyp) return;
    if (pn(l.len, 0) === r.len && sameRun(l.byPlan, r.run)) return;
    out[l.id] = { len: r.len, run: r.run };
  });
  return out;
}
