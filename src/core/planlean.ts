import type { Stroke } from './wallshape';

export type Warp = [number, number, number, number, number, number, number, number, number];

type V3 = [number, number, number];

const NEAR = Math.sin((30 * Math.PI) / 180);
const LOOSE = Math.sin((1.2 * Math.PI) / 180);
const ROUNDS = 8;
const FEW = 3;
const ENOUGH = 0.8;
const LENS = 0.75;
const LENS_MIN = 0.5;
const LENS_MAX = 3;
const FAR = 1e-4;

export const spotAt = (m: Warp, x: number, y: number): [number, number] => {
  const z = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / z, (m[3] * x + m[4] * y + m[5]) / z];
};

export const mixed = (a: Warp, b: Warp): Warp => {
  const at = (i: number, j: number): number => a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return [at(0, 0), at(0, 1), at(0, 2), at(1, 0), at(1, 1), at(1, 2), at(2, 0), at(2, 1), at(2, 2)];
};

export function undone([a, b, c, d, e, f, g, h, i]: Warp): Warp {
  const [p, q, r] = [e * i - f * h, f * g - d * i, d * h - e * g];
  const s = a * p + b * q + c * r;
  return [p, c * h - b * i, b * f - c * e, q, a * i - c * g, c * d - a * f, r, b * g - a * h, a * e - b * d].map(v => v / s) as Warp;
}

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => {
  const n = Math.hypot(...a) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};

function weakest(m: number[]): V3 {
  const a = [...m];
  const v = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  for (let n = 0; n < 40; n++) {
    let [p, q] = [0, 1];
    if (Math.abs(a[2]) > Math.abs(a[1])) [p, q] = [0, 2];
    if (Math.abs(a[5]) > Math.abs(a[p * 3 + q])) [p, q] = [1, 2];
    if (Math.abs(a[p * 3 + q]) < 1e-14) break;
    const t = 0.5 * Math.atan2(2 * a[p * 3 + q], a[q * 4] - a[p * 4]);
    const [c, s] = [Math.cos(t), Math.sin(t)];
    for (let k = 0; k < 3; k++) {
      const [x, y] = [a[k * 3 + p], a[k * 3 + q]];
      a[k * 3 + p] = c * x - s * y;
      a[k * 3 + q] = s * x + c * y;
    }
    for (let k = 0; k < 3; k++) {
      const [x, y] = [a[p * 3 + k], a[q * 3 + k]];
      a[p * 3 + k] = c * x - s * y;
      a[q * 3 + k] = s * x + c * y;
      const [i, j] = [v[k * 3 + p], v[k * 3 + q]];
      v[k * 3 + p] = c * i - s * j;
      v[k * 3 + q] = s * i + c * j;
    }
  }
  const at = [0, 1, 2].reduce((b, i) => (a[i * 4] < a[b * 4] ? i : b), 0);
  return [v[at], v[3 + at], v[6 + at]];
}

interface Mark {
  line: V3;
  x: number;
  y: number;
  ux: number;
  uy: number;
  len: number;
}

const awayFrom = (v: V3, q: Mark): number => {
  const [dx, dy] = [v[0] - v[2] * q.x, v[1] - v[2] * q.y];
  return Math.abs(dx * q.uy - dy * q.ux) / (Math.hypot(dx, dy) || 1);
};

function vanish(all: Mark[], start: V3): { at: V3; hold: number } | null {
  let at = start;
  let hold = 0;
  for (let n = 0; n < ROUNDS; n++) {
    const wide = n < 3 ? 6 : n < 5 ? 2.5 : 1;
    const own = all.filter(q => awayFrom(at, q) < (n ? LOOSE * wide : NEAR));
    if (own.length < FEW) return null;
    const m = Array<number>(9).fill(0);
    for (const q of own) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[i * 3 + j] += q.line[i] * q.line[j] * q.len ** 3;
    at = weakest(m);
    hold = own.reduce((s, q) => s + q.len, 0);
  }
  return { at, hold };
}

export interface Lean {
  warp: Warp;
  shift: number;
}

function mainWay(all: Mark[]): number {
  let [best, at] = [-1, 0];
  for (let deg = -45; deg < 45; deg++) {
    const a = (deg * Math.PI) / 180;
    const [ux, uy] = [Math.cos(a), Math.sin(a)];
    const s = all.reduce((n, q) => {
      const off = Math.min(Math.abs(q.ux * uy - q.uy * ux), Math.abs(q.ux * ux + q.uy * uy));
      return n + q.len * Math.max(0, 1 - off / 0.1);
    }, 0) * (1 - Math.abs(deg) / 900);
    if (s > best) [best, at] = [s, a];
  }
  return at;
}

export function leanOf(strokes: Stroke[], w: number, h: number): Lean | null {
  const long = Math.max(w, h);
  const all = strokes.map(([x1, y1, x2, y2]): Mark => {
    const [ax, ay, bx, by] = [(x1 - w / 2) / long, (y1 - h / 2) / long, (x2 - w / 2) / long, (y2 - h / 2) / long];
    const len = Math.hypot(bx - ax, by - ay) || 1e-9;
    const [ux, uy] = [(bx - ax) / len, (by - ay) / len];
    return { line: [-uy, ux, uy * ax - ux * ay], x: (ax + bx) / 2, y: (ay + by) / 2, ux, uy, len };
  });
  const a = mainWay(all);
  const across = vanish(all, [Math.cos(a), Math.sin(a), 0]);
  const down = vanish(all, [-Math.sin(a), Math.cos(a), 0]);
  if (!across || !down) return null;
  if (across.hold + down.hold < ENOUGH * all.reduce((s, q) => s + q.len, 0) * 0.75) return null;
  const [p, q] = [across.at, down.at];
  const deep = p[2] * q[2];
  const square = Math.abs(deep) > FAR ? -(p[0] * q[0] + p[1] * q[1]) / deep : 0;
  const f = square > LENS_MIN ** 2 && square < LENS_MAX ** 2 ? Math.sqrt(square) : LENS;
  const lay = (v: V3): V3 => unit([v[0] / f, v[1] / f, v[2]]);
  let [r1, r2] = [lay(p), lay(q)];
  if (r1[0] < 0) r1 = [-r1[0], -r1[1], -r1[2]];
  if (r2[1] < 0) r2 = [-r2[0], -r2[1], -r2[2]];
  const half = dot(r1, r2) / 2;
  const [s1, s2] = [unit([r1[0] - half * r2[0], r1[1] - half * r2[1], r1[2] - half * r2[2]]), unit([r2[0] - half * r1[0], r2[1] - half * r1[1], r2[2] - half * r1[2]])];
  const s3 = cross(s1, s2);
  if (s3[2] < 0.5) return null;
  const turn: Warp = [f * s1[0] / f, f * s1[1] / f, f * s1[2], f * s2[0] / f, f * s2[1] / f, f * s2[2], s3[0] / f, s3[1] / f, s3[2]];
  const [cx, cy] = [w / 2, h / 2];
  const warp = mixed([long, 0, cx, 0, long, cy, 0, 0, 1], mixed(turn, [1 / long, 0, -cx / long, 0, 1 / long, -cy / long, 0, 0, 1]));
  const [mx, my] = spotAt(warp, cx, cy);
  const e = long / 100;
  const [nx, ny] = spotAt(warp, cx + e, cy + e);
  const k = Math.hypot(nx - mx, ny - my) / (e * Math.SQRT2);
  const flat = mixed([1 / k, 0, cx - mx / k, 0, 1 / k, cy - my / k, 0, 0, 1], warp);
  const shift = Math.max(...[[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => {
    const [u, v] = spotAt(flat, x, y);
    return Math.hypot(u - x, v - y);
  })) / long;
  return { warp: flat, shift };
}
