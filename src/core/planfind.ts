import type { GapKind, Swing } from './planpoints';
import { alongOf, edgesOf, facing, offOf, roomArea, spotOn } from './roomplan';
import type { Ink } from './wallfind';
import { bridged, shapeIn } from './wallshape';

export interface Seen {
  w: number;
  h: number;
  wall: Uint8Array;
  door: Uint8Array;
  win: Uint8Array;
}

export interface Hole {
  k: GapKind;
  x: number;
  y: number;
  ux: number;
  uy: number;
  len: number;
  thick: number;
  sure: number;
  leaf?: Swing;
}

export type Pass = Pick<Hole, 'x' | 'y' | 'ux' | 'uy' | 'len'>;

export type Frame = [number, number, number, number];

export interface Found {
  rooms: number[][];
  open: boolean[];
  holes: Hole[];
  passes: Pass[];
  mm: number;
}

const HALF = 128;
const EDGE = 115;
const FAINT = 25;
const DOOR_MM = 800;
const DOOR_SAYS = 0.75;
const PLAN_MM = 9000;
const ROOM_DEEP = 400;
const SEAL_MM = [500, 900, 1400, 2000];
const SEAL_MAX = 4200;
const SEAL_LEAN = Math.sin((12 * Math.PI) / 180);
const NECK = 1.35;
const PASS_MM = 1300;
const PASS_WIDE = 2200;
const PASS_DEEP = 600;
const PASS_LEAST = 600;
const PASS_PAD = 1.5;
const POCKET_M2 = 1.5;
const POCKET_DEEP = 900;
const APART_MM = 900;
const APART_SHARE = 0.25;
const BENT_FULL = 0.6;
const PART_LEAST = 0.15;
const BESIDE_THICK = 0.6;
const CRACKS_MM = [0, 90, 180];

interface Part {
  n: number;
  l: number;
  t: number;
  r: number;
  b: number;
  px: number[];
}

function partsOf(px: Uint8Array, w: number, h: number, wide: boolean, keep = true): { at: Int32Array; list: Part[] } {
  const at = new Int32Array(w * h).fill(-1);
  const list: Part[] = [];
  const stack = new Int32Array(w * h);
  const steps = wide ? [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] : [[0, -1], [-1, 0], [1, 0], [0, 1]];
  const [du, dv, step] = [Int32Array.from(steps, q => q[0]), Int32Array.from(steps, q => q[1]), Int32Array.from(steps, q => q[1] * w + q[0])];
  const count = steps.length;
  for (let s = 0; s < px.length; s++) {
    if (!px[s] || at[s] >= 0) continue;
    const id = list.length;
    const own: number[] = [];
    let n = 0;
    let l = w;
    let t = h;
    let r = -1;
    let b = -1;
    let top = 1;
    at[s] = id;
    stack[0] = s;
    while (top) {
      const i = stack[--top];
      const x = i % w;
      const y = (i - x) / w;
      n++;
      if (keep) own.push(i);
      if (x < l) l = x;
      if (x > r) r = x;
      if (y < t) t = y;
      if (y > b) b = y;
      const inner = x > 0 && y > 0 && x < w - 1 && y < h - 1;
      for (let k = 0; k < count; k++) {
        if (!inner && (x + du[k] < 0 || y + dv[k] < 0 || x + du[k] >= w || y + dv[k] >= h)) continue;
        const j = i + step[k];
        if (at[j] >= 0 || !px[j]) continue;
        at[j] = id;
        stack[top++] = j;
      }
    }
    list.push({ n, l, t, r, b, px: own });
  }
  return { at, list };
}

function flags(n: number, is: (i: number) => boolean): Uint8Array {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (is(i)) out[i] = 1;
  return out;
}

function thicken(px: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const line = (from: Uint8Array, n: number, m: number, a: number, b: number): Uint8Array => {
    const out = new Uint8Array(from.length);
    for (let j = 0; j < m; j++) for (let i = 0, last = -Infinity; i < n + r; i++) {
      if (i < n && from[i * a + j * b]) last = i;
      if (i >= r && last >= i - 2 * r) out[(i - r) * a + j * b] = 1;
    }
    return out;
  };
  return line(line(px, w, h, 1, w), h, w, w, 1);
}

interface Cluster {
  id: number;
  box: Frame;
  frame: boolean;
  score: number;
}

function clusters(s: Seen): { at: Int32Array; ink: Uint8Array; list: Cluster[] } {
  const { w, h } = s;
  const long = Math.max(w, h);
  const ink = new Uint8Array(w * h);
  for (let i = 0; i < ink.length; i++) ink[i] = s.wall[i] + s.door[i] + s.win[i] >= EDGE ? 1 : 0;
  const { at, list } = partsOf(thicken(ink, w, h, Math.max(1, Math.round(long * 0.009))), w, h, true, false);
  const own = list.map((): Frame => [w, h, 0, 0]);
  const size = new Float64Array(list.length);
  for (let i = 0; i < ink.length; i++) {
    if (!ink[i]) continue;
    const b = own[at[i]];
    const [x, y] = [i % w, Math.floor(i / w)];
    size[at[i]]++;
    b[0] = Math.min(b[0], x);
    b[1] = Math.min(b[1], y);
    b[2] = Math.max(b[2], x + 1);
    b[3] = Math.max(b[3], y + 1);
  }
  const rim = 0.025 * long;
  return {
    at,
    ink,
    list: own.map((box, id): Cluster => {
      const [bw, bh] = [Math.max(1, box[2] - box[0]), Math.max(1, box[3] - box[1])];
      const full = size[id] / (bw * bh);
      const sides = [box[0] < rim, box[1] < rim, box[2] > w - rim, box[3] > h - rim].filter(Boolean).length;
      const frame = (sides >= 3 && full < 0.1) || Math.min(bw, bh) < 0.03 * long;
      return { id, box, frame, score: size[id] * Math.sqrt(Math.min(full, 0.12)) * (frame || full > 0.38 ? 0.05 : 1) };
    }).filter(c => size[c.id] > 0).sort((a, b) => b.score - a.score)
  };
}

export function planFrame(s: Seen): Frame {
  const { list: [top, ...rest] } = clusters(s);
  if (!top) return [0, 0, s.w, s.h];
  const all = [top, ...rest.filter(c => !c.frame && c.score > 0.5 * top.score)].map(c => c.box);
  const [l, t, r, b] = [Math.min(...all.map(q => q[0])), Math.min(...all.map(q => q[1])), Math.max(...all.map(q => q[2])), Math.max(...all.map(q => q[3]))];
  const pad = Math.round(0.05 * Math.max(r - l, b - t)) + 4;
  return [Math.max(0, l - pad), Math.max(0, t - pad), Math.min(s.w, r + pad), Math.min(s.h, b + pad)];
}

export function planOnly(s: Seen): Seen {
  const { at, list } = clusters(s);
  const top = list[0]?.score ?? 0;
  const bad = new Set(list.filter((c, i) => i > 0 && (c.frame || c.score < 0.02 * top)).map(c => c.id));
  if (!bad.size) return s;
  const wipe = (px: Uint8Array): Uint8Array => px.map((v, i) => (at[i] >= 0 && bad.has(at[i]) ? 0 : v));
  return { ...s, wall: wipe(s.wall), door: wipe(s.door), win: wipe(s.win) };
}

interface Blob {
  k: GapKind;
  px: number[];
  x: number;
  y: number;
  ux: number;
  uy: number;
  len: number;
  thick: number;
  sure: number;
}

function blobOf(px: number[], k: GapKind, s: Seen): Blob {
  let [x, y, p] = [0, 0, 0];
  for (const i of px) {
    x += i % s.w;
    y += Math.floor(i / s.w);
    p += s[k][i];
  }
  const n = px.length;
  x = x / n + 0.5;
  y = y / n + 0.5;
  let [xx, xy, yy] = [0, 0, 0];
  for (const i of px) {
    const [dx, dy] = [(i % s.w) + 0.5 - x, Math.floor(i / s.w) + 0.5 - y];
    xx += dx * dx;
    xy += dx * dy;
    yy += dy * dy;
  }
  const lean = Math.atan2(2 * xy, xx - yy) / 2;
  const fit = (a: number): Blob => {
    const [ux, uy] = [Math.cos(a), Math.sin(a)];
    let [lo, hi, down, up] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const i of px) {
      const [dx, dy] = [(i % s.w) + 0.5 - x, Math.floor(i / s.w) + 0.5 - y];
      const [t, o] = [dx * ux + dy * uy, dy * ux - dx * uy];
      lo = Math.min(lo, t);
      hi = Math.max(hi, t);
      down = Math.min(down, o);
      up = Math.max(up, o);
    }
    const [mt, mo] = [(lo + hi) / 2, (down + up) / 2];
    return { k, px, x: x + ux * mt - uy * mo, y: y + uy * mt + ux * mo, ux, uy, len: hi - lo + 1, thick: up - down + 1, sure: p / n / 255 };
  };
  const all = [0, Math.PI / 2, lean].map(fit);
  const best = all.reduce((a, b) => (b.len * b.thick < a.len * a.thick * 0.9 ? b : a));
  return best.len >= best.thick ? best : { ...best, ux: -best.uy, uy: best.ux, len: best.thick, thick: best.len };
}

function straight(px: number[], w: number, h: number): number[][] {
  const at = new Map(px.map((i, n) => [i, n]));
  const runs = (step: number): Uint32Array => {
    const out = new Uint32Array(px.length);
    px.forEach(i => {
      if (at.has(i - step)) return;
      const run: number[] = [];
      for (let j = i, n = at.get(j); n !== undefined; j += step, n = at.get(j)) run.push(n);
      for (const n of run) out[n] = run.length;
    });
    return out;
  };
  const [across, down] = [runs(1), runs(w)];
  const parts = [true, false].flatMap(flat => {
    const mask = new Uint8Array(w * h);
    px.forEach((i, n) => { if (across[n] >= down[n] === flat) mask[i] = 1; });
    return partsOf(mask, w, h, true).list.map(p => p.px);
  });
  return parts.filter(p => p.length >= px.length * PART_LEAST);
}

export function holesOf(s: Seen, least: number): Hole[] {
  const { w, h } = s;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = s.door[i] + s.win[i] >= EDGE ? 1 : 0;
  const kindAt = (i: number): GapKind => s.door[i] > s.win[i] ? 'door' : 'win';
  const bent = (b: Blob): Blob[] => {
    if (b.px.length > b.len * b.thick * BENT_FULL || b.len < least) return [b];
    const parts = straight(b.px, w, h);
    return parts.length > 1 ? parts.map(q => blobOf(q, b.k, s)) : [b];
  };
  const blobs = partsOf(mask, w, h, true).list.filter(p => p.n >= 8).flatMap((p): Blob[] => {
    let [d, g] = [0, 0];
    for (const i of p.px) {
      d += s.door[i];
      g += s.win[i];
    }
    const whole = blobOf(p.px, d > g ? 'door' : 'win', s);
    const parts = (['door', 'win'] as const).flatMap(k => {
      const own = p.px.filter(i => s[k][i] >= EDGE && kindAt(i) === k);
      return own.length > 8 ? [blobOf(own, k, s)] : [];
    });
    const beside = parts.length > 1 && parts.every(q => q.len >= least && q.thick >= whole.thick * BESIDE_THICK && Math.abs(q.ux * whole.ux + q.uy * whole.uy) > 0.9);
    return beside || Math.min(d, g) > 0.3 * (d + g) ? parts : [whole];
  }).flatMap(bent);
  const wall = (x: number, y: number): boolean => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    return i >= 0 && j >= 0 && i < w && j < h && s.wall[j * w + i] >= HALF;
  };
  const solid = (x: number, y: number, ux: number, uy: number, thick: number): boolean => {
    const r = Math.max(1, Math.floor(thick / 4));
    let n = 0;
    for (let k = -r; k <= r; k++) if (wall(x - uy * k, y + ux * k)) n++;
    return n > r;
  };
  const held: Record<GapKind, Set<number>> = { door: new Set(), win: new Set() };
  for (const b of blobs) if (b.len >= least) for (const i of b.px) held[b.k].add(i);
  const other = (x: number, y: number, k: GapKind): boolean => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    return i >= 0 && j >= 0 && i < w && j < h && held[k === 'door' ? 'win' : 'door'].has(j * w + i);
  };
  const reach = (b: Blob, ux: number, uy: number, from: number, max: number): number => {
    for (let k = 0; k < max; k++) {
      const [x, y] = [b.x + ux * (from + k + 0.5), b.y + uy * (from + k + 0.5)];
      if (solid(x, y, ux, uy, b.thick) || other(x, y, b.k)) return k;
    }
    return -1;
  };
  const all = blobs.filter(b => b.len >= least * 0.35).map(b => {
    let [ux, uy] = [b.ux, b.uy];
    if (b.len < 1.6 * b.thick) {
      let best = Infinity;
      for (const [vx, vy] of [[b.ux, b.uy], [-b.uy, b.ux]]) {
        const [p, q] = [reach(b, vx, vy, 1, least * 7), reach(b, -vx, -vy, 1, least * 7)];
        if (p < 0 || q < 0 || p + q >= best) continue;
        best = p + q;
        [ux, uy] = [vx, vy];
      }
    }
    let [lo, hi] = [Infinity, -Infinity];
    for (const i of b.px) {
      const t = ((i % w) + 0.5 - b.x) * ux + (Math.floor(i / w) + 0.5 - b.y) * uy;
      lo = Math.min(lo, t - 0.5);
      hi = Math.max(hi, t + 0.5);
    }
    const raw = hi - lo;
    const max = Math.max(least * 2.2, raw * 1.3);
    const [far, near] = [reach(b, ux, uy, hi, max), reach(b, -ux, -uy, -lo, max)];
    if (far > 0) hi += far;
    if (near > 0) lo -= near;
    const mid = (lo + hi) / 2;
    return { k: b.k, x: b.x + ux * mid, y: b.y + uy * mid, ux, uy, len: hi - lo, thick: ux === b.ux && uy === b.uy ? b.thick : b.len, sure: b.sure, n: b.px.length, held: far >= 0 && near >= 0, raw };
  }).sort((a, b) => b.n - a.n);
  const out: typeof all = [];
  for (const q of all) {
    const same = out.some(o => {
      const [dx, dy] = [q.x - o.x, q.y - o.y];
      const along = Math.abs(dx * o.ux + dy * o.uy);
      const off = Math.abs(dy * o.ux - dx * o.uy);
      return off < Math.max(o.thick, q.thick, 4) * 0.9 && along < ((o.len + q.len) / 2) * 0.72 && (Math.abs(q.ux * o.ux + q.uy * o.uy) > 0.7 || q.n < 0.5 * o.n);
    });
    if (!same) out.push(q);
  }
  return out.filter(q => q.len >= least && (q.held || q.raw > 1.1 * least))
    .map(({ k, x, y, ux, uy, len, thick, sure, held }) => ({ k, x, y, ux, uy, len, thick, sure: held ? sure : sure * 0.6 }));
}

function usualDoor(doors: Hole[]): number {
  const list = [...doors].sort((a, b) => a.len - b.len);
  const half = list.reduce((sum, q) => sum + q.len * q.sure, 0) / 2;
  let sum = 0;
  return list.find(q => (sum += q.len * q.sure) >= half)?.len ?? 0;
}

function wholeMm(s: Seen): number {
  const [l, t, r, b] = planFrame(s);
  return PLAN_MM / Math.max(1, Math.min(r - l, b - t));
}

export function roughMm(s: Seen, holes: Hole[]): number {
  const doors = holes.filter(q => q.k === 'door');
  const whole = wholeMm(s);
  const byDoor = doors.length > 1 ? (DOOR_MM / usualDoor(doors)) ** DOOR_SAYS * whole ** (1 - DOOR_SAYS) : whole;
  return Math.min(whole * 2.5, Math.max(whole / 2.5, byDoor));
}

function shut(s: Seen, holes: Hole[]): Uint8Array {
  const { w, h } = s;
  const px = new Uint8Array(w * h);
  for (let i = 0; i < px.length; i++) px[i] = s.wall[i] + s.door[i] + s.win[i] >= EDGE ? 1 : 0;
  for (const q of holes) {
    const half = Math.max(1.5, q.thick * 0.3);
    for (let t = -q.len / 2 - 2; t <= q.len / 2 + 2; t += 0.5) for (let o = -half; o <= half; o += 0.5) {
      const [x, y] = [Math.floor(q.x + q.ux * t - q.uy * o), Math.floor(q.y + q.uy * t + q.ux * o)];
      if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = 1;
    }
  }
  return px;
}

function deepest(part: Part, w: number): { i: number; d: number } {
  const [bw, bh] = [part.r - part.l + 3, part.b - part.t + 3];
  const d = new Float32Array(bw * bh);
  for (const i of part.px) d[(Math.floor(i / w) - part.t + 1) * bw + (i % w) - part.l + 1] = 1e9;
  const low = (i: number, j: number, c: number): void => { if (d[j] + c < d[i]) d[i] = d[j] + c; };
  for (let y = 1; y < bh - 1; y++) for (let x = 1; x < bw - 1; x++) {
    const i = y * bw + x;
    if (!d[i]) continue;
    low(i, i - 1, 1);
    low(i, i - bw, 1);
    low(i, i - bw - 1, 1.41);
    low(i, i - bw + 1, 1.41);
  }
  let [best, at] = [0, part.px[0]];
  for (let y = bh - 2; y > 0; y--) for (let x = bw - 2; x > 0; x--) {
    const i = y * bw + x;
    if (!d[i]) continue;
    low(i, i + 1, 1);
    low(i, i + bw, 1);
    low(i, i + bw + 1, 1.41);
    low(i, i + bw - 1, 1.41);
    if (d[i] > best) [best, at] = [d[i], (y + part.t - 1) * w + x + part.l - 1];
  }
  return { i: at, d: best };
}

function farFrom(px: Uint8Array, w: number, h: number): Float32Array {
  const [W, H] = [w + 2, h + 2];
  const d = new Float32Array(W * H).fill(1e9);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[y * w + x]) d[(y + 1) * W + x + 1] = 0;
  const pass = (first: number, step: number): void => {
    for (let y = 0; y < h; y++) for (let x = 0, i = first + step * y * W; x < w; x++, i += step) {
      let best = d[i];
      if (!best) continue;
      const side = d[i - step] + 1;
      const line = d[i - step * W] + 1;
      const near = d[i - step * (W + 1)] + 1.41;
      const far = d[i - step * (W - 1)] + 1.41;
      if (side < best) best = side;
      if (line < best) best = line;
      if (near < best) best = near;
      if (far < best) best = far;
      d[i] = best;
    }
  };
  pass(W + 1, 1);
  pass(h * W + w, -1);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) out.set(d.subarray((y + 1) * W + 1, (y + 1) * W + 1 + w), y * w);
  return out;
}

const deepFirst = (d: Float32Array): Float64Array => {
  const keys = new Float64Array(d.length);
  let n = 0;
  for (let i = 0; i < d.length; i++) if (d[i] > 0) keys[n++] = i - Math.round(d[i] * 100) * d.length;
  return keys.subarray(0, n).sort().map(v => ((v % d.length) + d.length) % d.length);
};

type Line = [number, number, number, number];

function mouthsOf(part: Part, inside: Uint8Array, px: Uint8Array, w: number, h: number): Line[] {
  const rim = new Uint8Array(w * h);
  const free = (j: number): boolean => !px[j] && !inside[j];
  for (const i of part.px) if (free(i - 1) || free(i + 1) || free(i - w) || free(i + w)) rim[i] = 1;
  return partsOf(rim, w, h, true).list.map((p): Line => {
    const far = (from: number): number => p.px.reduce((a, b) => (Math.hypot((b % w) - (from % w), (b - (b % w) - from + (from % w)) / w) > Math.hypot((a % w) - (from % w), (a - (a % w) - from + (from % w)) / w) ? b : a));
    const a = far(p.px[0]);
    const b = far(a);
    return [a % w, Math.floor(a / w), b % w, Math.floor(b / w)];
  });
}

function sealed(closed: Ink, mm: number): { ink: Ink; seals: Line[] } {
  const edge = Math.ceil(SEAL_MM[SEAL_MM.length - 1] / mm) + 2;
  const [w, h] = [closed.w + 2 * edge, closed.h + 2 * edge];
  const px = new Uint8Array(w * h);
  for (let y = 0; y < closed.h; y++) px.set(closed.px.subarray(y * closed.w, (y + 1) * closed.w), (y + edge) * w + edge);
  const seals: Line[] = [];
  const draw = ([x1, y1, x2, y2]: Line): void => {
    const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 2));
    for (let t = -4; t <= n + 4; t++) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      px[Math.round(y1 + ((y2 - y1) * t) / n + v) * w + Math.round(x1 + ((x2 - x1) * t) / n + u)] = 1;
    }
  };
  for (const r of SEAL_MM.map(v => v / mm)) {
    const d = farFrom(px, w, h);
    const { at } = partsOf(flags(d.length, i => d[i] > r), w, h, false, false);
    const out = flags(at.length, i => at[i] >= 0 && at[i] === at[0]);
    const near = farFrom(out, w, h);
    const { at: all } = partsOf(px.map(v => (v ? 0 : 1)), w, h, false, false);
    const inside = flags(px.length, i => !px[i] && all[i] === all[0] && near[i] > r + 1);
    for (const p of partsOf(inside, w, h, false).list) {
      if (p.n * mm * mm < POCKET_M2 * 1e6 || deepest(p, w).d * 2 * mm < POCKET_DEEP) continue;
      const mouths = mouthsOf(p, inside, px, w, h).filter(q => Math.hypot(q[2] - q[0], q[3] - q[1]) > 2);
      const fit = mouths.every(([x1, y1, x2, y2]) => {
        const len = Math.hypot(x2 - x1, y2 - y1);
        return len * mm <= SEAL_MAX && Math.min(Math.abs(x2 - x1), Math.abs(y2 - y1)) <= Math.max(3, len * SEAL_LEAN);
      });
      if (!mouths.length || !fit) continue;
      mouths.forEach(draw);
      seals.push(...mouths.map(q => q.map(v => v - edge) as Line));
    }
  }
  const ink = new Uint8Array(closed.px.length);
  for (let y = 0; y < closed.h; y++) ink.set(px.subarray((y + edge) * w + edge, (y + edge) * w + edge + closed.w), y * closed.w);
  return { ink: { px: ink, w: closed.w, h: closed.h }, seals };
}

function calmed({ px, w, h }: Ink, r: number): Ink {
  if (r < 1) return { px, w, h };
  const flip = (a: Uint8Array): Uint8Array => a.map(v => (v ? 0 : 1));
  return { px: flip(thicken(flip(thicken(px, w, h, r)), w, h, r)), w, h };
}

function passages({ px, w, h }: Ink, mm: number, wide: number): Line[] {
  const d = farFrom(px, w, h);
  const up = new Int32Array(d.length).fill(-1);
  const size = new Int32Array(d.length);
  const root = (i: number): number => {
    let at = i;
    while (up[at] !== at) at = up[at] = up[up[at]];
    return at;
  };
  const big = (i: number, neck: number): boolean => size[i] * mm * mm >= POCKET_M2 * 1e6 && d[i] * 2 * mm >= POCKET_DEEP && d[i] > neck * NECK;
  const across = (i: number): Line | null => {
    const [x, y, r] = [i % w, Math.floor(i / w), Math.ceil(d[i]) + 3];
    const hits: [number, number, number][] = [];
    for (let v = Math.max(0, y - r); v <= Math.min(h - 1, y + r); v++) for (let u = Math.max(0, x - r); u <= Math.min(w - 1, x + r); u++) if (px[v * w + u]) hits.push([u - x, v - y, Math.hypot(u - x, v - y)]);
    const near = (list: typeof hits): (typeof hits)[number] | undefined => list.reduce<(typeof hits)[number] | undefined>((a, b) => (a && a[2] <= b[2] ? a : b), undefined);
    const a = near(hits);
    const b = a && near(hits.filter(q => q[0] * a[0] + q[1] * a[1] < -0.8 * q[2] * a[2]));
    if (!a || !b) return null;
    const [dx, dy] = [Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])];
    return Math.min(dx, dy) <= Math.max(3, Math.hypot(dx, dy) * SEAL_LEAN) ? [x + a[0], y + a[1], x + b[0], y + b[1]] : null;
  };
  const out: Line[] = [];
  const order = deepFirst(d);
  const near = new Int32Array(4);
  for (let n = 0; n < order.length; n++) {
    const i = order[n];
    up[i] = i;
    size[i] = 1;
    const x = i % w;
    near[0] = x > 0 ? i - 1 : -1;
    near[1] = x < w - 1 ? i + 1 : -1;
    near[2] = i - w;
    near[3] = i + w;
    for (let k = 0; k < 4; k++) {
      const j = near[k];
      if (j < 0 || j >= d.length || up[j] < 0) continue;
      const [a, b] = [root(i), root(j)];
      if (a === b) continue;
      if (d[i] * 2 * mm <= wide && big(a, d[i]) && big(b, d[i])) {
        const line = across(i);
        if (line) out.push(line);
      }
      const [top, low] = d[a] >= d[b] ? [a, b] : [b, a];
      up[low] = top;
      size[top] += size[low];
    }
  }
  return out;
}

function drawn({ px, w, h }: Ink, lines: Line[]): Ink {
  const next = px.slice();
  for (const [x1, y1, x2, y2] of lines) {
    const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 2));
    for (let t = 0; t <= n; t++) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const [x, y] = [Math.round(x1 + ((x2 - x1) * t) / n + u), Math.round(y1 + ((y2 - y1) * t) / n + v)];
      if (x >= 0 && y >= 0 && x < w && y < h) next[y * w + x] = 1;
    }
  }
  return { px: next, w, h };
}

type RoomAt = { at: number[]; open: boolean };

function outlined(ink: Ink, seals: Line[], mm: number): { rooms: RoomAt[]; lost: boolean } {
  const { w, h } = ink;
  const made = new Map<number, Ink>();
  const inks = CRACKS_MM.map(v => (): Ink => {
    const got = made.get(v) ?? calmed(ink, Math.round(v / 2 / mm + 0.4));
    made.set(v, got);
    return got;
  });
  const { at: ids, list } = partsOf(ink.px.map(v => (v ? 0 : 1)), w, h, false);
  const loose = new Set(seals.flatMap(([x1, y1, x2, y2]) => {
    const [x, y] = [(x1 + x2) / 2, (y1 + y2) / 2];
    return [-4, 4].flatMap(k => [[x + k, y], [x, y + k]]).map(([u, v]) => (u >= 0 && v >= 0 && u < w && v < h ? ids[Math.floor(v) * w + Math.floor(u)] : -1));
  }));
  let lost = false;
  const rooms = list.flatMap((p, id) => {
    if (p.l < 2 || p.t < 2 || p.r > w - 3 || p.b > h - 3) return [];
    const { i, d } = deepest(p, w);
    if (d * 2 * mm < ROOM_DEEP) return [];
    const at = inks.reduce<number[] | null>((was, make) => was ?? shapeIn(make(), (i % w) + 0.5, Math.floor(i / w) + 0.5, mm), null);
    lost ||= !at && p.n * mm * mm >= POCKET_M2 * 1e6;
    return at ? [{ at, open: loose.has(id) }] : [];
  });
  return { rooms, lost };
}

export function roomsOf(s: Seen, holes: Hole[], mm: number): RoomAt[] {
  const { ink, seals } = sealed(bridged({ px: shut(s, holes), w: s.w, h: s.h }, mm), mm);
  const first = outlined(drawn(ink, passages(ink, mm, PASS_MM)), seals, mm);
  if (!first.lost) return first.rooms;
  const wide = outlined(drawn(ink, passages(ink, mm, PASS_WIDE)), seals, mm);
  const area = (list: RoomAt[]): number => list.reduce((sum, r) => sum + roomArea(r.at, mm), 0);
  return area(wide.rooms) > area(first.rooms) * 1.05 ? wide.rooms : first.rooms;
}

function gapOf(a: number[], b: number[]): number {
  let best = Infinity;
  for (const [p, q] of [[a, b], [b, a]]) {
    for (const e of edgesOf(q)) {
      for (let i = 0; i < p.length; i += 2) {
        const t = Math.min(e.len, Math.max(0, (p[i] - e.x) * e.ux + (p[i + 1] - e.y) * e.uy));
        best = Math.min(best, Math.hypot(p[i] - e.x - e.ux * t, p[i + 1] - e.y - e.uy * t));
      }
    }
  }
  return best;
}

function together<T extends { at: number[] }>(rooms: T[], mm: number): T[] {
  const group = rooms.map((_r, i) => i);
  const root = (i: number): number => (group[i] === i ? i : root(group[i]));
  rooms.forEach((a, i) => rooms.slice(0, i).forEach((b, j) => {
    if (root(i) !== root(j) && gapOf(a.at, b.at) * mm <= APART_MM) group[root(i)] = root(j);
  }));
  const size = new Map<number, number>();
  rooms.forEach((r, i) => size.set(root(i), (size.get(root(i)) ?? 0) + roomArea(r.at, mm)));
  const least = Math.max(0, ...size.values()) * APART_SHARE;
  return rooms.filter((_r, i) => (size.get(root(i)) ?? 0) >= least);
}

function bolder(s: Seen): Seen {
  const { w, h } = s;
  const strong = (i: number): boolean => s.wall[i] + s.door[i] + s.win[i] >= EDGE;
  const wall = s.wall.slice();
  let more = false;
  for (const p of partsOf(flags(w * h, i => s.wall[i] >= FAINT || strong(i)), w, h, true).list) {
    if (p.px.some(strong)) for (const i of p.px) if (!strong(i)) {
      wall[i] = EDGE;
      more = true;
    }
  }
  return more ? { ...s, wall } : s;
}

function passesOf(s: Seen, holes: Hole[], rooms: number[][], mm: number): Pass[] {
  const { w, h } = s;
  const px = shut(s, holes);
  const inked = (x: number, y: number): boolean => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    if (i < 0 || j < 0 || i >= w || j >= h) return true;
    const at = j * w + i;
    return px[at] === 1 || s.wall[at] + s.door[at] + s.win[at] >= FAINT;
  };
  const edges = rooms.map(edgesOf);
  const out: Pass[] = [];
  edges.forEach((own, i) => edges.slice(i + 1).forEach(all => own.forEach(e => all.forEach(q => {
    if (facing(e, q) > -0.98) return;
    const off = offOf(e, q.x + (q.ux * q.len) / 2, q.y + (q.uy * q.len) / 2);
    if (off < -1 || off * mm > PASS_DEEP) return;
    const [a, b] = [alongOf(e, q.x, q.y), alongOf(e, q.x + q.ux * q.len, q.y + q.uy * q.len)].sort((x, y) => x - y);
    const [lo, hi] = [Math.max(0, a), Math.min(e.len, b)];
    const clear = (t: number): boolean => {
      const [x, y] = spotOn(e, t);
      for (let d = -PASS_PAD; d <= off + PASS_PAD; d += 0.5) if (inked(x + e.nx * d, y + e.ny * d)) return false;
      return true;
    };
    let from = -1;
    for (let t = lo + 0.5; t <= hi + 0.5; t += 0.5) {
      const free = t <= hi && clear(t);
      if (free && from < 0) from = t;
      if (free || from < 0) continue;
      const len = t - from;
      if (len * mm >= PASS_LEAST) {
        const [x, y] = spotOn(e, from + len / 2);
        out.push({ x: x + (e.nx * off) / 2, y: y + (e.ny * off) / 2, ux: e.ux, uy: e.uy, len });
      }
      from = -1;
    }
  }))));
  return out;
}

export function findPlan(seen: Seen): Found {
  const s = planOnly(seen);
  const holes = holesOf(s, 0.015 * Math.max(s.w, s.h));
  let mm = roughMm(s, holes);
  let list = roomsOf(s, holes, mm);
  const least = Math.min(mm, wholeMm(s));
  if (!list.length && holes.length && least < mm) list = roomsOf(s, holes, mm = least);
  const bold = list.length ? s : bolder(s);
  if (bold !== s) list = roomsOf(bold, holes, mm = least);
  const rooms = together(list, mm);
  return { rooms: rooms.map(r => r.at), open: rooms.map(r => r.open), holes, passes: passesOf(bold, holes, rooms.map(r => r.at), mm), mm };
}

export function inkOfPlan(seen: Seen): Ink {
  const s = planOnly(seen);
  return { w: s.w, h: s.h, px: s.wall.map(v => (v >= HALF ? 1 : 0)) };
}
