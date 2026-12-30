export type P2 = [number, number];

export interface Side {
  thick: number;
  low: boolean;
  ext?: boolean;
}

export interface Ring {
  at: P2[];
  holes: P2[][];
}

export interface Block {
  owner: number;
  low: boolean;
  out: boolean;
  rings: Ring[];
}

export interface Skin2 {
  a: P2;
  b: P2;
  n: P2;
  owner: number;
  low: boolean;
  step: boolean;
}

export interface Shell {
  blocks: Block[];
  joins: Skin2[];
  skins: Skin2[];
}

const SNAP = 1e4;
const EPS = 4e-4;
const TINY = 1e-5;
const WELD = 1e-3;
const NEAR = 2.5e-4;
const SHAFT = 1.5;
const MITER = 3;
const IN = -1;
const OUT = -2;
const FILL = -3;

const snap = (v: number): number => Math.round(v * SNAP) / SNAP;
function welder(values: number[]): (v: number) => number {
  const to = new Map<number, number>();
  let from = -Infinity;
  [...new Set(values)].sort((a, b) => a - b).forEach(v => {
    if (v - from > WELD) from = snap(v);
    to.set(v, from);
  });
  return v => to.get(v) ?? snap(v);
}
const keyOf = (p: P2): string => p[0] + ' ' + p[1];
const cross = (o: P2, a: P2, b: P2): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
export const ringArea = (at: P2[]): number => at.reduce((s, p, i) => {
  const q = at[(i + 1) % at.length];
  return s + p[0] * q[1] - q[0] * p[1];
}, 0) / 2;

export function within(at: P2[], x: number, y: number): boolean {
  let on = false;
  for (let i = 0, j = at.length - 1; i < at.length; j = i++) {
    const [[ax, ay], [bx, by]] = [at[i], at[j]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) on = !on;
  }
  return on;
}

const facesOf = (at: P2[], thick: number[]): { quad: P2[]; n: P2 }[] => {
  const cw = ringArea(at) > 0 ? 1 : -1;
  const n = at.length;
  const norm = at.map((p, i): P2 => {
    const q = at[(i + 1) % n];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [((q[1] - p[1]) / len) * cw, (-(q[0] - p[0]) / len) * cw];
  });
  const corner = (i: number): P2 => {
    const [p, k] = [at[i], (i + n - 1) % n];
    const [[ax, ay], [bx, by]] = [norm[k], norm[i]];
    const [t, u] = [thick[k], thick[i]];
    const det = ax * by - ay * bx;
    if (Math.abs(det) < 0.05) return [p[0] + bx * Math.max(t, u), p[1] + by * Math.max(t, u)];
    const d: P2 = [(t * by - u * ay) / det, (u * ax - t * bx) / det];
    const far = Math.hypot(...d);
    const max = Math.max(t, u) * MITER;
    const k2 = far > max ? max / far : 1;
    return [p[0] + d[0] * k2, p[1] + d[1] * k2];
  };
  const far = at.map((_p, i) => corner(i));
  return at.map((p, i) => ({ quad: [p, at[(i + 1) % n], far[(i + 1) % n], far[i]], n: norm[i] }));
};

function splitAll(segs: [P2, P2][]): [P2, P2][] {
  const known = new Map<string, P2>();
  const cell = (v: number): number => Math.floor(v / NEAR);
  const one = (p: P2): P2 => {
    const [cx, cy] = [cell(p[0]), cell(p[1])];
    for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) {
      const q = known.get(x + ' ' + y);
      if (q && Math.hypot(q[0] - p[0], q[1] - p[1]) < NEAR) return q;
    }
    known.set(cx + ' ' + cy, p);
    return p;
  };
  segs.forEach(s => s.forEach(one));
  const cuts = segs.map(([a, b]): [number, P2][] => [[0, one(a)], [1, one(b)]]);
  const lens = segs.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]));
  const drop = (i: number, p: P2): void => {
    const [a, b] = segs[i];
    const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (lens[i] * lens[i]);
    if (t > 0 && t < 1 && Math.abs(cross(a, b, p)) / lens[i] < 1.5 / SNAP) cuts[i].push([t, one(p)]);
  };
  for (let i = 0; i < segs.length; i++) {
    const [a, b] = segs[i];
    for (let k = i + 1; k < segs.length; k++) {
      const [c, d] = segs[k];
      if (Math.max(a[0], b[0]) < Math.min(c[0], d[0]) - 1e-3 || Math.max(c[0], d[0]) < Math.min(a[0], b[0]) - 1e-3
        || Math.max(a[1], b[1]) < Math.min(c[1], d[1]) - 1e-3 || Math.max(c[1], d[1]) < Math.min(a[1], b[1]) - 1e-3) continue;
      drop(i, c);
      drop(i, d);
      drop(k, a);
      drop(k, b);
      const det = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
      if (Math.abs(det) < 1e-9 * lens[i] * lens[k]) continue;
      const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / det;
      const u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / det;
      if (t > 0 && t < 1 && u > 0 && u < 1) {
        const p = one([snap(a[0] + (b[0] - a[0]) * t), snap(a[1] + (b[1] - a[1]) * t)]);
        cuts[i].push([t, p]);
        cuts[k].push([u, p]);
      }
    }
  }
  const seen = new Set<string>();
  return cuts.flatMap(list => {
    const pts = list.sort((x, y) => x[0] - y[0]).map(([, p]) => p);
    return pts.slice(1).flatMap((q, k): [P2, P2][] => {
      const p = pts[k];
      const [ka, kb] = [keyOf(p), keyOf(q)];
      const id = ka < kb ? ka + '|' + kb : kb + '|' + ka;
      if (ka === kb || seen.has(id)) return [];
      seen.add(id);
      return [[p, q]];
    });
  });
}

function trace(edges: [P2, P2][]): P2[][] {
  const from = new Map<string, number[]>();
  edges.forEach(([a], i) => from.set(keyOf(a), [...(from.get(keyOf(a)) ?? []), i]));
  const used = new Set<number>();
  const rings: P2[][] = [];
  edges.forEach((_e, start) => {
    if (used.has(start)) return;
    const ring: P2[] = [];
    let i = start;
    while (!used.has(i)) {
      used.add(i);
      const [a, b] = edges[i];
      ring.push(a);
      const next = (from.get(keyOf(b)) ?? []).filter(k => !used.has(k));
      if (!next.length) break;
      const turn = (k: number): number => {
        const c = edges[k][1];
        return Math.atan2(cross(a, b, c), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]));
      };
      i = next.reduce((m, k) => (turn(k) > turn(m) ? k : m));
    }
    const clean = ring.filter((p, k) => {
      const [q, r] = [ring[(k + ring.length - 1) % ring.length], ring[(k + 1) % ring.length]];
      return Math.abs(cross(q, p, r)) > 1.5e-4 * Math.hypot(r[0] - q[0], r[1] - q[1]) || (p[0] - q[0]) * (r[0] - p[0]) + (p[1] - q[1]) * (r[1] - p[1]) < 0;
    });
    if (clean.length > 2 && Math.abs(ringArea(clean)) > TINY) rings.push(clean);
  });
  return rings;
}

function nest(all: P2[][]): Ring[] {
  const out: Ring[] = all.filter(r => ringArea(r) > 0).map(at => ({ at, holes: [] }));
  all.filter(r => ringArea(r) < 0).forEach(h => {
    const [a, b] = h;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [x, y] = [(a[0] + b[0]) / 2 - ((b[1] - a[1]) / len) * EPS, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / len) * EPS];
    const home = out.filter(r => within(r.at, x, y)).sort((p, q) => ringArea(p.at) - ringArea(q.at))[0];
    home?.holes.push(h);
  });
  return out;
}

export function shellOf(rough: P2[][], sides: Side[][], slots: P2[][] = []): Shell {
  const drawn = rough.flatMap((at, i) => facesOf(at, sides[i].map(s => s.thick)).map((q, k) => ({ ...q, low: sides[i][k].low, ext: sides[i][k].ext === true })));
  const all = [...rough.flat(), ...slots.flat(), ...drawn.flatMap(q => q.quad)];
  const [wx, wy] = [welder(all.map(p => p[0])), welder(all.map(p => p[1]))];
  const weld = (at: P2[]): P2[] => at.map(([x, y]): P2 => [wx(x), wy(y)]);
  const [rooms, cuts] = [rough.map(weld), slots.map(weld)];
  const quads = drawn.map(q => ({ ...q, quad: weld(q.quad) }));
  const order = quads.map((_q, i) => i).sort((a, b) => Number(quads[a].low) - Number(quads[b].low) || Number(quads[b].ext) - Number(quads[a].ext) || a - b);
  const loop = (at: P2[]): [P2, P2][] => at.map((p, i) => [[snap(p[0]), snap(p[1])], [snap(at[(i + 1) % at.length][0]), snap(at[(i + 1) % at.length][1])]]);
  const segs = [...rooms, ...quads.map(q => q.quad), ...cuts].flatMap(loop).filter(([a, b]) => keyOf(a) !== keyOf(b));
  const parts = splitAll(segs);
  const label = (x: number, y: number): number => {
    if (rooms.some(r => within(r, x, y)) || cuts.some(r => within(r, x, y))) return IN;
    return order.find(i => within(quads[i].quad, x, y)) ?? OUT;
  };
  const both = parts.map(([a, b]) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [mx, my, nx, ny] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (-(b[1] - a[1]) / len) * EPS, ((b[0] - a[0]) / len) * EPS];
    return { a, b, l: label(mx + nx, my + ny), r: label(mx - nx, my - ny) };
  });
  const edgesFor = (v: number): [P2, P2][] => both.flatMap(({ a, b, l, r }): [P2, P2][] => (l === v && r !== v ? [[a, b]] : r === v && l !== v ? [[b, a]] : []));
  const voids = nest(trace(edgesFor(OUT))).filter(q => ringArea(q.at) < SHAFT);
  const filled = (x: number, y: number): boolean => voids.some(q => within(q.at, x, y));
  if (voids.length) {
    both.forEach(e => {
      const len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
      const [mx, my, nx, ny] = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2, (-(e.b[1] - e.a[1]) / len) * EPS, ((e.b[0] - e.a[0]) / len) * EPS];
      if (e.l === OUT && filled(mx + nx, my + ny)) e.l = FILL;
      if (e.r === OUT && filled(mx - nx, my - ny)) e.r = FILL;
    });
  }
  const open = new Set(both.flatMap(e => (e.l === OUT ? [e.r] : e.r === OUT ? [e.l] : [])));
  const blocks = quads.flatMap((q, owner): Block[] => {
    const rings = nest(trace(edgesFor(owner)));
    return rings.length ? [{ owner, low: q.low, out: open.has(owner), rings }] : [];
  });
  if (voids.length) blocks.push({ owner: -1, low: false, out: false, rings: voids });
  const make = (p: P2, q: P2, owner: number, step: boolean): Skin2 => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return { a: p, b: q, n: [(q[1] - p[1]) / len, -(q[0] - p[0]) / len], owner, low: quads[owner].low, step };
  };
  const joins = both.flatMap(({ a, b, l, r }): Skin2[] => (l >= 0 && r >= 0 && l !== r && quads[l].low === quads[r].low && (open.has(l) || open.has(r)) ? [make(a, b, l, false), make(b, a, r, false)] : []));
  const skins = both.flatMap(({ a, b, l, r }): Skin2[] => {
    if (l >= 0 && r === OUT) return [make(a, b, l, false)];
    if (r >= 0 && l === OUT) return [make(b, a, r, false)];
    if (l >= 0 && r >= 0 && quads[l].low !== quads[r].low) return [quads[l].low ? make(b, a, r, true) : make(a, b, l, true)];
    return [];
  });
  return { blocks, joins, skins };
}
