import type { PlanLevel } from './planpoints';
import type { Edge } from './roomplan';
import { alongOf, edgesOf, facing, insideRoom, offOf, spotOn } from './roomplan';
import { unitMm } from './planscale';

const WALL_MM = 600;
const DRILL_MM = 500;
const OVERLAP_MM = 200;
const OPPOSITE = -Math.cos((8 * Math.PI) / 180);
const TOUCH = 0.02;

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

const thou = (v: number): number => Math.round(v * 1000) / 1000;
const cell = (v: number): number => Math.round(thou(v) * 10);
const keyOf = (x: number, y: number): string => cell(x) + ':' + cell(y);
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

const off = (e: Edge, x: number, y: number): number => {
  const t = alongOf(e, x, y);
  return Math.hypot(offOf(e, x, y), t - clamp(t, 0, e.len));
};

function build(lv: PlanLevel): WallNet {
  const mm = unitMm(lv);
  const reach = WALL_MM / mm;
  const over = OVERLAP_MM / mm;
  const rooms = (lv.rooms ?? []).map(r => ({ at: r.at, edges: edgesOf(r.at) }));
  const edges = rooms.flatMap(r => r.edges);
  const owner = rooms.flatMap((r, i) => r.edges.map(() => i));
  const stops = edges.map(e => new Set([0, e.len]));
  const xs: number[] = [];
  const ys: number[] = [];
  const links: [to: number, cost: number, d: number][][] = [];
  const ids = new Map<string, number>();
  const node = (x: number, y: number): number => {
    const k = keyOf(x, y);
    const was = ids.get(k);
    if (was !== undefined) return was;
    const id = xs.length;
    ids.set(k, id);
    xs.push(thou(x));
    ys.push(thou(y));
    links.push([]);
    return id;
  };
  const link = (a: number, b: number, extra = 0, d = Math.hypot(xs[a] - xs[b], ys[a] - ys[b])): void => {
    if (a === b) return;
    links[a].push([b, d + extra, d]);
    links[b].push([a, d + extra, d]);
  };
  const on = (e: Edge, t: number): number => node(...spotOn(e, t));

  const spots: [number, number][] = [...lv.pts, ...lv.panels, ...lv.boxes].map(p => [p.x, p.y]);
  if (lv.riser) spots.push(lv.riser);
  const hooks: { x: number; y: number; e: number; t: number }[] = [];
  new Map(spots.map(p => [keyOf(...p), p])).forEach(([x, y]) => {
    const home = rooms.find(r => insideRoom(r.at, x, y));
    const near = (home ? home.edges : edges).map(e => ({ i: edges.indexOf(e), d: off(e, x, y) })).sort((a, b) => a.d - b.d);
    (home ? near.slice(0, 1) : near.filter(q => q.d <= reach).slice(0, 4)).forEach(({ i }) => {
      const e = edges[i];
      const t = clamp(alongOf(e, x, y), 0, e.len);
      stops[i].add(t);
      hooks.push({ x, y, e: i, t });
    });
  });

  const across = (from: number, to: number, t: number): number => {
    const p = spotOn(edges[from], t);
    return clamp(alongOf(edges[to], ...p), 0, edges[to].len);
  };
  const doors: { a: number; b: number; lo: number; hi: number }[] = [];
  edges.forEach((e, i) => edges.forEach((f, k) => {
    if (k === i || facing(e, f) > OPPOSITE) return;
    const ends = [0, f.len].map(t => alongOf(e, ...spotOn(f, t)));
    const lo = Math.max(0, Math.min(...ends));
    const hi = Math.min(e.len, Math.max(...ends));
    if (hi - lo < 1) return;
    const gap = offOf(e, ...spotOn(f, across(i, k, (lo + hi) / 2)));
    if (gap > reach || gap < (owner[i] === owner[k] ? 0 : -over) || (gap <= 0 && k < i)) return;
    doors.push({ a: i, b: k, lo, hi });
  }));
  const within = (q: { lo: number; hi: number }, t: number): boolean => t >= q.lo - TOUCH && t <= q.hi + TOUCH;
  doors.forEach(q => {
    const both = [...stops[q.a], ...[...stops[q.b]].map(t => across(q.b, q.a, t)), q.lo, q.hi].filter(t => within(q, t));
    both.forEach(t => { stops[q.a].add(t); stops[q.b].add(across(q.a, q.b, t)); });
  });
  edges.forEach((e, i) => [...stops[i]].sort((a, b) => a - b).forEach((t, k, all) => { if (k) link(on(e, all[k - 1]), on(e, t)); }));
  doors.forEach(q => {
    const far = [...stops[q.b]];
    stops[q.a].forEach(t => {
      const to = across(q.a, q.b, t);
      if (within(q, t) && far.some(v => Math.abs(v - to) < TOUCH)) link(on(edges[q.a], t), on(edges[q.b], to), DRILL_MM / mm);
    });
  });
  const walls = xs.length;
  hooks.forEach(h => {
    const e = edges[h.e];
    link(node(h.x, h.y), on(e, h.t), 0, Math.abs(offOf(e, h.x, h.y)) + Math.abs(alongOf(e, h.x, h.y) - h.t));
  });

  const straight = (a: number, b: number, c: number): boolean => {
    const [dx, dy] = [xs[c] - xs[a], ys[c] - ys[a]];
    return Math.abs(dx * (ys[b] - ys[a]) - dy * (xs[b] - xs[a])) <= 0.1 * Math.hypot(dx, dy) && (xs[b] - xs[a]) * (xs[c] - xs[b]) + (ys[b] - ys[a]) * (ys[c] - ys[b]) >= 0;
  };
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
      let kept = way[0];
      way.forEach((i, k) => {
        if (k) d += Math.min(...links[way[k - 1]].filter(l => l[0] === i).map(l => l[2]));
        if (k && k < way.length - 1 && straight(kept, i, way[k + 1])) return;
        pts.push(xs[i], ys[i]);
        kept = i;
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
