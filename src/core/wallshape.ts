import { isSimple, isSquare } from './planpoints';
import { boxOf as frameOf, insideRoom, rectAt, roomArea } from './roomplan';
import type { Ink, WallInks } from './wallfind';
import { roomIn } from './wallfind';

const STEP_MM = 45;
const SIDE_MM = 170;
const SPAN_MM = 1500;
const DOOR_MM = 950;
const WINDOW_MM = 2600;
const STUB_MM = 250;
const JAMB_MM = 110;
const ALIGN_MM = 60;
const THICK_MM = 450;
const WALL_MIN = 700;
const SPECK_MM = 200;
const LONGER = 1.25;
const SQUARE = 0.34;
const ALIKE = Math.cos((20 * Math.PI) / 180);
const END_MM = 60;
const AREA_MIN = 0.8;
const AREA_MAX = 150;
const TAP_PX = 8;
const CROOKED = Math.sin((8 * Math.PI) / 180);
const FULL = 0.97;
const LEAF_MM = 130;
const LEAF_MAX = 1100;
const SHEET_MM = 65;
const CRACK_MM = 100;
const LEAN = Math.tan((2.5 * Math.PI) / 180);
const STRAIGHT = Math.cos((5 * Math.PI) / 180);
const LEDGE_MM = 120;
const LABEL_MM = 1300;
const PASS_MM = 1300;
const DEEP_MM = 700;
const MEND_MM = 450;

type Pt = [number, number];

interface Side {
  x: number;
  y: number;
  ux: number;
  uy: number;
  from: [number, number];
  to: [number, number];
  len: number;
}

function pour(open: (i: number) => boolean, start: number, w: number, h: number): Uint8Array | null {
  const seen = new Uint8Array(w * h);
  const stack = [start];
  seen[start] = 1;
  while (stack.length) {
    const i = stack.pop() as number;
    const [x, y] = [i % w, Math.floor(i / w)];
    if (x < 2 || y < 2 || x > w - 3 || y > h - 3) return null;
    for (const j of [i - 1, i + 1, i - w, i + w]) {
      if (seen[j] || !open(j)) continue;
      seen[j] = 1;
      stack.push(j);
    }
  }
  return seen;
}

type Loop = [number, number][];

const TURNS: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

function loopsOf(px: ArrayLike<number>, w: number, h: number): Loop[] {
  const on = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && px[y * w + x] === 1;
  const seen = new Uint8Array((w + 1) * (h + 1));
  const out: Loop[] = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (!on(i, j) || on(i, j - 1) || seen[j * (w + 1) + i]) continue;
    const loop: Loop = [];
    let [x, y, d] = [i, j, 0];
    do {
      loop.push([x, y]);
      if (d === 0) seen[y * (w + 1) + x] = 1;
      const [dx, dy] = TURNS[d];
      x += dx;
      y += dy;
      const ahead = (q: number): boolean => on(x + [0, -1, -1, 0][q], y + [0, 0, -1, -1][q]);
      if (!ahead(d)) d = (d + 1) % 4;
      else if (ahead((d + 3) % 4)) d = (d + 3) % 4;
    } while (x !== i || y !== j || d !== 0);
    out.push(loop);
  }
  return out;
}

function bends(pts: [number, number][], tol: number): [number, number][][] {
  const out: [number, number][][] = [];
  const cut = (a: number, b: number): void => {
    const [p, q] = [pts[a], pts[b]];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    let far = tol;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const [dx, dy] = [pts[i][0] - p[0], pts[i][1] - p[1]];
      const d = len < 1 ? Math.hypot(dx, dy) : Math.abs((q[0] - p[0]) * dy - (q[1] - p[1]) * dx) / len;
      if (d > far) {
        far = d;
        at = i;
      }
    }
    if (at < 0) {
      out.push(pts.slice(a, b + 1));
      return;
    }
    cut(a, at);
    cut(at, b);
  };
  if (pts.length > 1) cut(0, pts.length - 1);
  return out;
}

function sideOf(pts: [number, number][], lean = LEAN): Side {
  const trim = Math.min(4, Math.floor(pts.length / 6));
  const at = pts.slice(trim, pts.length - trim);
  const x = at.reduce((s, p) => s + p[0], 0) / at.length;
  const y = at.reduce((s, p) => s + p[1], 0) / at.length;
  let [xx, xy, yy] = [0, 0, 0];
  for (const [px, py] of at) {
    xx += (px - x) ** 2;
    xy += (px - x) * (py - y);
    yy += (py - y) ** 2;
  }
  const a = Math.atan2(2 * xy, xx - yy) / 2;
  let [ux, uy] = [Math.cos(a), Math.sin(a)];
  if (Math.abs(uy) < lean * Math.abs(ux)) [ux, uy] = [Math.sign(ux), 0];
  else if (Math.abs(ux) < lean * Math.abs(uy)) [ux, uy] = [0, Math.sign(uy)];
  const [p, q] = [pts[0], pts[pts.length - 1]];
  if ((q[0] - p[0]) * ux + (q[1] - p[1]) * uy < 0) [ux, uy] = [-ux, -uy];
  const on = ([px, py]: [number, number]): [number, number] => {
    const t = (px - x) * ux + (py - y) * uy;
    return [x + ux * t, y + uy * t];
  };
  return { x, y, ux, uy, from: on(p), to: on(q), len: Math.hypot(q[0] - p[0], q[1] - p[1]) };
}

const offOf = (s: Side, [x, y]: [number, number]): number => Math.abs((x - s.x) * s.uy - (y - s.y) * s.ux);

function join(a: Side, b: Side, span: number): [number, number][] {
  const cross = a.ux * b.uy - a.uy * b.ux;
  if (Math.abs(cross) > 0.17) {
    const t = ((b.x - a.x) * b.uy - (b.y - a.y) * b.ux) / cross;
    const p: [number, number] = [a.ux && b.ux ? a.x + a.ux * t : a.ux ? b.x : a.x, a.uy && b.uy ? a.y + a.uy * t : a.uy ? b.y : a.y];
    if (Math.hypot(p[0] - a.to[0], p[1] - a.to[1]) < span && Math.hypot(p[0] - b.from[0], p[1] - b.from[1]) < span) return [p];
  }
  const step = (a.to[0] - b.from[0]) * a.ux + (a.to[1] - b.from[1]) * a.uy;
  if (Math.abs(cross) < 0.09 && Math.abs(step) < span / 4 && (!a.ux || !a.uy)) {
    const [x, y] = [(a.to[0] + b.from[0]) / 2, (a.to[1] + b.from[1]) / 2];
    return a.ux ? [[x, a.y], [x, b.y]] : [[a.x, y], [b.x, y]];
  }
  return [a.to, b.from];
}

function sidesOf(loop: Loop, tol: number, min: number, lean = LEAN): Side[] {
  let far = 0;
  let at = 0;
  loop.forEach(([x, y], i) => {
    const d = Math.hypot(x - loop[0][0], y - loop[0][1]);
    if (d > far) [far, at] = [d, i];
  });
  if (far < min) return [];
  const round = [...loop.slice(at), ...loop.slice(0, at)];
  far = 0;
  round.forEach(([x, y], i) => {
    const d = Math.hypot(x - round[0][0], y - round[0][1]);
    if (d > far) [far, at] = [d, i];
  });
  return [round.slice(0, at + 1), [...round.slice(at), round[0]]].flatMap(q => bends(q, tol)).filter(b => Math.hypot(b[0][0] - b[b.length - 1][0], b[0][1] - b[b.length - 1][1]) >= min).map(b => sideOf(b, lean));
}

const boxOf = (loop: Loop): [number, number] => {
  let [l, t, r, b] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of loop) {
    l = Math.min(l, x);
    t = Math.min(t, y);
    r = Math.max(r, x);
    b = Math.max(b, y);
  }
  return loop.length ? [r - l, b - t] : [0, 0];
};
const spread = (loop: Loop): number => boxOf(loop)[0] * boxOf(loop)[1];
const reachOf = (loop: Loop): number => Math.max(...boxOf(loop));

function trued(s: Side, by: Side[]): Side {
  for (const b of by) for (const [ux, uy] of [[b.ux, b.uy], [-b.uy, b.ux]]) {
    const way = s.ux * ux + s.uy * uy;
    if (b.len > s.len && Math.abs(way) > ALIKE) return { ...s, ux: ux * Math.sign(way), uy: uy * Math.sign(way) };
  }
  return s;
}

const ringed = (sides: Side[], short: number): [Side, Side, Side][] => sides.map((s, i) => {
  const [prev, next] = [sides[(i + sides.length - 1) % sides.length], sides[(i + 1) % sides.length]];
  return [s.len < short ? trued(s, [prev, next]) : s, prev, next];
});

function solidOnly({ px, w, h }: Ink, least: number): Uint8Array {
  const out = Uint8Array.from(px);
  const seen = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) {
    if (!px[i] || seen[i]) continue;
    const part = [i];
    seen[i] = 1;
    let [l, r, t, b] = [w, 0, h, 0];
    for (let n = 0; n < part.length; n++) {
      const x = part[n] % w;
      const y = Math.floor(part[n] / w);
      [l, r, t, b] = [Math.min(l, x), Math.max(r, x), Math.min(t, y), Math.max(b, y)];
      for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) {
        const j = v * w + u;
        if (!px[j] || seen[j]) continue;
        seen[j] = 1;
        part.push(j);
      }
    }
    if (Math.max(r - l, b - t) < least) for (const j of part) out[j] = 0;
  }
  return out;
}

export function bridged(walls: Ink, mm: number): Ink {
  const { w, h } = walls;
  const px = solidOnly(walls, SPECK_MM / mm);
  const out = Uint8Array.from(px);
  const deep = Math.max(2, 30 / mm);
  const thin = THICK_MM / mm;
  const solid = (x: number, y: number): boolean => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    return i >= 0 && j >= 0 && i < w && j < h && px[j * w + i] === 1;
  };
  const run = (x: number, y: number, ux: number, uy: number, max: number): number => {
    let t = 0;
    while (t < max && solid(x + ux * t, y + uy * t)) t++;
    return t;
  };
  for (const loop of loopsOf(px, w, h).filter(q => reachOf(q) * mm >= WALL_MIN)) for (const [s, prev, next] of ringed(sidesOf(loop, Math.max(2, STEP_MM / mm), JAMB_MM / mm), THICK_MM / mm)) {
    const [nx, ny] = [-s.uy, s.ux];
    for (const [end, k, by] of [[s.to, 1, next], [s.from, -1, prev]] as const) {
      const [ux, uy] = [s.ux * k, s.uy * k];
      const meet = k > 0 ? by.from : by.to;
      if (Math.hypot(meet[0] - end[0], meet[1] - end[1]) * mm < JAMB_MM && by.len * mm > SIDE_MM && by.ux * s.ux + by.uy * s.uy > SQUARE) continue;
      if (run(end[0] + nx * 1.5 - ux * 4, end[1] + ny * 1.5 - uy * 4, nx, ny, thin) >= Math.min(thin, s.len / LONGER)) continue;
      const [x, y] = [end[0] + nx * deep, end[1] + ny * deep];
      const at = (t: number): [number, number] => [x + ux * t, y + uy * t];
      let from = -END_MM / mm;
      while (from <= END_MM / mm && solid(...at(from))) from++;
      if (from > END_MM / mm) continue;
      let to = from;
      while ((to - from) * mm <= WINDOW_MM && !solid(...at(to))) to++;
      const gap = (to - from) * mm;
      if (gap > WINDOW_MM) continue;
      const across = (t: number): [number, number] => {
        const [fx, fy] = at(t);
        return solid(fx, fy) ? [run(fx, fy, nx, ny, thin), run(fx, fy, -nx, -ny, thin)] : [thin, thin];
      };
      const own = across(from - 4);
      const facing = [Math.max(2, 20 / mm), Math.max(4, 45 / mm)].every(t => across(to + t).every((v, i) => v < thin && Math.abs(v - own[i]) * mm <= ALIGN_MM));
      if (!facing && (gap > DOOR_MM || s.len * mm < STUB_MM)) continue;
      for (let q = from - 1; q <= to; q += 0.5) {
        const [i, j] = at(q).map(Math.floor);
        if (i > 0 && j > 0 && i < w && j < h) for (const c of [j * w + i, j * w + i - 1, (j - 1) * w + i]) out[c] = 1;
      }
    }
  }
  return { px: out, w, h };
}

const alike = (a: Side, b: Side, tol: number): boolean => a.ux * b.ux + a.uy * b.uy > STRAIGHT && offOf(a, b.from) < tol && offOf(a, b.to) < tol && offOf(b, a.from) < tol;
const fuse = (a: Side, b: Side): Side => ({ ...(a.len >= b.len ? a : b), from: a.from, to: b.to, len: a.len + b.len });

function merged(sides: Side[], tol: number): Side[] {
  const out: Side[] = [];
  for (const s of sides) {
    const last: Side | undefined = out[out.length - 1];
    if (last && alike(last, s, tol)) out[out.length - 1] = fuse(last, s);
    else out.push(s);
  }
  if (out.length > 2 && alike(out[out.length - 1], out[0], tol)) out[0] = fuse(out.pop() as Side, out[0]);
  return out;
}

function smooth(sides: Side[], mm: number): Side[] {
  const n = sides.length;
  for (let i = 0; n > 4 && i < n; i++) for (const step of [1, 2]) {
    const [a, b] = [sides[i], sides[(i + step) % n]];
    if (a.ux * b.ux + a.uy * b.uy > -STRAIGHT) continue;
    const off = ((b.from[1] - a.y) * a.ux - (b.from[0] - a.x) * a.uy) * mm;
    const [short, long] = [Math.min(a.len, b.len), Math.max(a.len, b.len)];
    if (off < -LEAF_MM || off > CRACK_MM || (off < -SHEET_MM && short * mm > LEAF_MAX)) continue;
    const rest = (long - short) * mm < SIDE_MM ? [] : [a.len > b.len
      ? { ...a, to: [a.to[0] - a.ux * short, a.to[1] - a.uy * short] as [number, number], len: long - short }
      : { ...b, from: [b.from[0] + b.ux * short, b.from[1] + b.uy * short] as [number, number], len: long - short }];
    const cut = Array.from({ length: n - step - 1 }, (_v, k) => sides[(i + step + 1 + k) % n]);
    return smooth(merged([...rest, ...cut], (STEP_MM / mm) * 1.5), mm);
  }
  return sides;
}

function nearest({ px, w, h }: Ink, x: number, y: number, r: number): number {
  let at = -1;
  let best = Infinity;
  for (let j = Math.max(3, Math.round(y) - r); j <= Math.min(h - 4, Math.round(y) + r); j++) for (let i = Math.max(3, Math.round(x) - r); i <= Math.min(w - 4, Math.round(x) + r); i++) {
    const d = Math.hypot(i - x, j - y);
    if (px[j * w + i] || d >= best) continue;
    best = d;
    at = j * w + i;
  }
  return at;
}

const meetOf = (a: Pt, b: Pt, c: Pt, d: Pt): Pt | null => {
  const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]];
  const cross = ux * vy - uy * vx;
  if (Math.abs(cross) < SQUARE * Math.hypot(ux, uy) * Math.hypot(vx, vy)) return null;
  const t = ((c[0] - a[0]) * vy - (c[1] - a[1]) * vx) / cross;
  return [a[0] + ux * t, a[1] + uy * t];
};

const farOf = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

function without(pts: Pt[], i: number, max: number): Pt[] | null {
  const n = pts.length;
  const p = (k: number): Pt => pts[(((i + k) % n) + n) % n];
  const near = (q: Pt | null, ...to: Pt[]): q is Pt => !!q && to.every(o => farOf(q, o) <= max);
  const put = (from: number, count: number, q: Pt): Pt[] => pts.flatMap((o, k) => {
    const d = (k - i - from + n * 2) % n;
    return d >= count ? [o] : d ? [] : [q];
  });
  const one = meetOf(p(-1), p(0), p(1), p(2));
  if (near(one, p(0), p(1))) return put(0, 2, one);
  if (n < 6) return null;
  const long = farOf(p(-1), p(0)) >= farOf(p(1), p(2));
  const two = long ? meetOf(p(-1), p(0), p(2), p(3)) : meetOf(p(1), p(2), p(-2), p(-1));
  return near(two, long ? p(2) : p(-1)) ? put(long ? 0 : -1, 3, two) : null;
}

export function tidy(at: number[], mm: number): number[] {
  const pts = Array.from({ length: at.length / 2 }, (_v, k): Pt => [at[k * 2], at[k * 2 + 1]]);
  const max = LEDGE_MM / mm;
  const order = pts.map((q, k) => ({ k, len: farOf(q, pts[(k + 1) % pts.length]) })).filter(e => e.len < max).sort((a, b) => a.len - b.len);
  for (const { k } of pts.length > 3 ? order : []) {
    const next = without(pts, k, max * 2)?.flat();
    if (next && isSimple(next)) return tidy(next, mm);
  }
  return at;
}

const pairs = (at: number[]): Pt[] => Array.from({ length: at.length / 2 }, (_v, k): Pt => [at[k * 2], at[k * 2 + 1]]);

function plain(pts: Pt[]): Pt[] {
  const n = pts.length;
  const i = pts.findIndex((q, k) => {
    const [a, b] = [pts[(k + n - 1) % n], pts[(k + 1) % n]];
    return farOf(a, q) < 0.7 || Math.abs((q[0] - a[0]) * (b[1] - q[1]) - (q[1] - a[1]) * (b[0] - q[0])) < 0.35 * Math.max(1, farOf(a, b));
  });
  return i < 0 || n < 4 ? pts : plain(pts.filter((_q, k) => k !== i));
}

function mended(at: number[], mm: number): number[] {
  let pts = plain(pairs(at));
  while (pts.length > 4 && !isSimple(pts.flat())) {
    const steps = pts.map((q, k) => ({ k, len: farOf(q, pts[(k + 1) % pts.length]) })).filter(e => e.len * mm < MEND_MM).sort((a, b) => a.len - b.len);
    const next = steps.map(e => without(pts, e.k, (MEND_MM * 2) / mm)).find(Boolean);
    if (!next) break;
    pts = plain(next);
  }
  return pts.flat();
}

const isLeaning = (s: Side): boolean => Math.min(Math.abs(s.ux), Math.abs(s.uy)) > CROOKED;

function shapeAt(closed: Ink, x: number, y: number, mm: number, mend = false): { at: number[]; leaning: boolean } | null {
  const { px, w, h } = closed;
  const start = nearest(closed, x, y, TAP_PX);
  const room = start < 0 ? null : pour(i => !px[i], start, w, h);
  if (!room) return null;
  const ring = loopsOf(room, w, h).reduce<Loop>((a, b) => (spread(b) > spread(a) ? b : a), []);
  const tol = Math.max(2, STEP_MM / mm);
  const sides = smooth(merged(sidesOf(ring, tol, SIDE_MM / mm), tol * 1.5), mm);
  if (sides.length < 3) return null;
  const raw = tidy(sides.flatMap((s, i) => join(s, sides[(i + 1) % sides.length], SPAN_MM / mm).flat()), mm);
  const at = mend ? tidy(mended(raw, mm), mm) : raw;
  if (!isSimple(at) || !insideRoom(at, x, y)) return null;
  const area = roomArea(at, mm);
  return area < AREA_MIN || (area > AREA_MAX && !mend) ? null : { at, leaning: sides.some(isLeaning) };
}

export type Stroke = [number, number, number, number];

export const strokesOf = ({ px, w, h }: Ink, tol: number, min: number): Stroke[] =>
  loopsOf(px, w, h).filter(q => reachOf(q) >= min).flatMap(q => sidesOf(q, tol, min, 0)).map(s => [...s.from, ...s.to]);

export const shapeIn = (closed: Ink, x: number, y: number, mm: number): number[] | null => shapeAt(closed, x, y, mm, true)?.at ?? null;

export function parted(at: number[], x: number, y: number, mm: number): number[] {
  const n = at.length / 2;
  const p = (i: number): Pt => [at[(i % n) * 2], at[(i % n) * 2 + 1]];
  const turn = (i: number): number => {
    const [a, b, c] = [p(i + n - 1), p(i), p(i + 1)];
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  };
  const way = Math.sign(at.reduce((sum, _v, k) => (k % 2 ? sum : sum + p(k / 2)[0] * p(k / 2 + 1)[1] - p(k / 2 + 1)[0] * p(k / 2)[1]), 0));
  const jambs = Array.from({ length: n }, (_v, i) => i).filter(i => farOf(p(i), p(i + 1)) * mm <= DEEP_MM && turn(i) * way < 0 && turn(i + 1) * way < 0);
  for (const i of jambs) for (const j of jambs) {
    if (j <= i) continue;
    const [a, b, c, d] = [p(i), p(i + 1), p(j), p(j + 1)];
    if (Math.max(farOf(a, d), farOf(b, c)) * mm > PASS_MM) continue;
    const parts = [Array.from({ length: j - i }, (_v, k) => p(i + 1 + k)), Array.from({ length: n - j + i }, (_v, k) => p(j + 1 + k))].map(q => q.filter((o, k) => {
      const [u, v] = [q[(k + q.length - 1) % q.length], q[(k + 1) % q.length]];
      return Math.abs((o[0] - u[0]) * (v[1] - o[1]) - (o[1] - u[1]) * (v[0] - o[0])) > farOf(u, v) * STEP_MM / mm;
    }).flat());
    if (parts.some(q => q.length < 6 || !isSimple(q) || roomArea(q, mm) < AREA_MIN)) continue;
    const own = parts.find(q => insideRoom(q, x, y));
    if (own) return parted(own, x, y, mm);
  }
  return at;
}

const linesKept = new WeakMap<Ink, Ink>();

function linesOf(raw: Ink, mm: number): Ink {
  const was = linesKept.get(raw);
  if (was) return was;
  const made = { ...raw, px: solidOnly(raw, LABEL_MM / mm) };
  linesKept.set(raw, made);
  return made;
}

export function roomShape(s: WallInks, closed: Ink, x: number, y: number, mm: number): number[] | null {
  const rect = roomIn(s, x, y);
  const got = shapeAt(closed, x, y, mm);
  if (!got) {
    const drawn = s.drawn ? shapeAt(linesOf(s.raw, mm), x, y, mm) : null;
    return drawn ? parted(drawn.at, x, y, mm) : rect && rectAt(rect);
  }
  if (!rect || got.leaning) return got.at;
  const [l, t, r, b] = frameOf(got.at);
  return isSquare(got.at) && roomArea(got.at, 1000) < (r - l) * (b - t) * FULL ? got.at : rectAt(rect);
}
