import type { PlanLevel } from './planpoints';
import type { Edge } from './roomplan';
import { edgesOf, insideRoom } from './roomplan';
import { unitMm } from './planscale';

const WALL_MM = 600;
const DRILL_MM = 500;
const OVERLAP_MM = 200;

export interface WallPath {
  d: number;
  pts: number[];
}

export interface WallNet {
  path: (a: [number, number], b: [number, number]) => WallPath | null;
  best: (at: [number, number][]) => [number, number] | null;
}

interface Tree {
  cost: Float64Array;
  prev: Int32Array;
}

const keyOf = (x: number, y: number): string => Math.round(x * 10) + ':' + Math.round(y * 10);
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

const off = (e: Edge, x: number, y: number): number => {
  const [c, t] = e.v ? [x, y] : [y, x];
  return Math.hypot(c - e.c, t - clamp(t, e.a, e.b));
};

function build(lv: PlanLevel): WallNet {
  const mm = unitMm(lv);
  const reach = WALL_MM / mm;
  const over = OVERLAP_MM / mm;
  const rooms = (lv.rooms ?? []).map(r => ({ at: r.at, edges: edgesOf(r.at) }));
  const edges = rooms.flatMap(r => r.edges);
  const owner = rooms.flatMap((r, i) => r.edges.map(() => i));
  const stops = edges.map(e => new Set([e.a, e.b]));
  const xs: number[] = [];
  const ys: number[] = [];
  const links: [number, number][][] = [];
  const ids = new Map<string, number>();
  const node = (x: number, y: number): number => {
    const k = keyOf(x, y);
    const was = ids.get(k);
    if (was !== undefined) return was;
    const id = xs.length;
    ids.set(k, id);
    xs.push(x);
    ys.push(y);
    links.push([]);
    return id;
  };
  const link = (a: number, b: number, extra = 0): void => {
    if (a === b) return;
    const w = Math.abs(xs[a] - xs[b]) + Math.abs(ys[a] - ys[b]) + extra;
    links[a].push([b, w]);
    links[b].push([a, w]);
  };
  const on = (e: Edge, t: number): number => (e.v ? node(e.c, t) : node(t, e.c));

  const spots: [number, number][] = [...lv.pts, ...lv.panels, ...lv.boxes].map(p => [p.x, p.y]);
  if (lv.riser) spots.push(lv.riser);
  const hooks: { x: number; y: number; e: number; t: number }[] = [];
  new Map(spots.map(p => [keyOf(...p), p])).forEach(([x, y]) => {
    const home = rooms.find(r => insideRoom(r.at, x, y));
    const near = (home ? home.edges : edges).map(e => ({ i: edges.indexOf(e), d: off(e, x, y) })).sort((a, b) => a.d - b.d);
    (home ? near.slice(0, 1) : near.filter(q => q.d <= reach).slice(0, 4)).forEach(({ i }) => {
      const e = edges[i];
      const t = clamp(e.v ? y : x, e.a, e.b);
      stops[i].add(t);
      hooks.push({ x, y, e: i, t });
    });
  });

  const doors: { a: number; b: number; lo: number; hi: number }[] = [];
  edges.forEach((e, i) => edges.forEach((f, k) => {
    const gap = (f.c - e.c) * e.out;
    if (k === i || e.v !== f.v || e.out === f.out || gap > reach || gap < (owner[i] === owner[k] ? 0 : -over) || (gap <= 0 && k < i)) return;
    const lo = Math.max(e.a, f.a);
    const hi = Math.min(e.b, f.b);
    if (hi - lo < 1) return;
    doors.push({ a: i, b: k, lo, hi });
  }));
  doors.forEach(q => {
    const both = [...stops[q.a], ...stops[q.b], q.lo, q.hi].filter(t => t >= q.lo && t <= q.hi);
    both.forEach(t => { stops[q.a].add(t); stops[q.b].add(t); });
  });
  edges.forEach((e, i) => [...stops[i]].sort((a, b) => a - b).forEach((t, k, all) => { if (k) link(on(e, all[k - 1]), on(e, t)); }));
  doors.forEach(q => stops[q.a].forEach(t => {
    if (t >= q.lo && t <= q.hi && stops[q.b].has(t)) link(on(edges[q.a], t), on(edges[q.b], t), DRILL_MM / mm);
  }));
  const walls = xs.length;
  hooks.forEach(h => link(node(h.x, h.y), on(edges[h.e], h.t)));

  const trees = new Map<number, Tree>();
  const tree = (from: number): Tree => {
    const was = trees.get(from);
    if (was) return was;
    const cost = new Float64Array(xs.length).fill(Infinity);
    const prev = new Int32Array(xs.length).fill(-1);
    const heap: [number, number][] = [[0, from]];
    cost[from] = 0;
    const swap = (i: number, k: number): void => { [heap[i], heap[k]] = [heap[k], heap[i]]; };
    while (heap.length) {
      const [d, at] = heap[0];
      const last = heap.pop() as [number, number];
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          const l = i * 2 + 1;
          const k = l + 1 < heap.length && heap[l + 1][0] < heap[l][0] ? l + 1 : l;
          if (k >= heap.length || heap[k][0] >= heap[i][0]) break;
          swap(i, k);
          i = k;
        }
      }
      if (d > cost[at]) continue;
      for (const [to, w] of links[at]) {
        if (d + w >= cost[to] - 1e-9) continue;
        cost[to] = d + w;
        prev[to] = at;
        heap.push([d + w, to]);
        for (let i = heap.length - 1; i > 0;) {
          const up = (i - 1) >> 1;
          if (heap[up][0] <= heap[i][0]) break;
          swap(i, up);
          i = up;
        }
      }
    }
    const out = { cost, prev };
    trees.set(from, out);
    return out;
  };

  return {
    path: (a, b) => {
      const from = ids.get(keyOf(...a));
      const to = ids.get(keyOf(...b));
      if (from === undefined || to === undefined) return null;
      const t = tree(from);
      if (!Number.isFinite(t.cost[to])) return null;
      const way: number[] = [];
      for (let i = to; i >= 0; i = t.prev[i]) way.unshift(i);
      let d = 0;
      const pts: number[] = [];
      way.forEach((i, k) => {
        if (k) d += Math.abs(xs[i] - xs[way[k - 1]]) + Math.abs(ys[i] - ys[way[k - 1]]);
        const bend = k === 0 || k === way.length - 1 || !((xs[way[k - 1]] === xs[i] && xs[i] === xs[way[k + 1]]) || (ys[way[k - 1]] === ys[i] && ys[i] === ys[way[k + 1]]));
        if (bend) pts.push(xs[i], ys[i]);
      });
      return { d, pts: pts.length === 2 ? [...pts, ...pts] : pts };
    },
    best: at => {
      const from = at.map(([x, y]) => {
        const i = ids.get(keyOf(x, y));
        return { x, y, cost: i === undefined ? null : tree(i).cost };
      });
      let top = Infinity;
      let most = 1;
      let win = -1;
      for (let i = 0; i < walls; i++) {
        let s = 0;
        let n = 0;
        from.forEach(p => {
          const d = p.cost ? p.cost[i] : Infinity;
          if (Number.isFinite(d)) n++;
          s += Number.isFinite(d) ? d : Math.abs(xs[i] - p.x) + Math.abs(ys[i] - p.y);
        });
        if (n > most || (n === most && s < top - 1e-9)) {
          most = n;
          top = s;
          win = i;
        }
      }
      return win < 0 ? null : [xs[win], ys[win]];
    }
  };
}

const nets = new WeakMap<PlanLevel, WallNet | null>();

export function wallNet(lv: PlanLevel): WallNet | null {
  const was = nets.get(lv);
  if (was !== undefined) return was;
  const net = lv.rooms?.length && unitMm(lv) ? build(lv) : null;
  nets.set(lv, net);
  return net;
}
