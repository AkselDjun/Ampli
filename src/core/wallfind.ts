import type { Edge, Rect } from './roomplan';

export interface Ink {
  px: Uint8Array;
  w: number;
  h: number;
}

const SHADE = 60;
const DARK = 0.72;
const SKEW_MAX = 6;
const SKEW_STEP = 0.25;
const SIDE_SHARE = 0.38;
const RUN_SHARE = 0.6;
const OWN_SHARE = 0.18;
const CLOSED_SHARE = 0.6;
const CORNER_SHARE = 0.25;
const FILL = 205;
const TINT = 225;
const WALL_MM = 60;
const ROOM_MM = 600;
const PAIR_MM = 200;
const PAIR_RUN_MM = 400;
const LINES_MAX = 40;
const LINE_SHARE = 0.6;
const SLACK = 2;

export function inkOf(gray: ArrayLike<number>, w: number, h: number): Ink {
  const sum = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += gray[y * w + x];
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
    }
  }
  const px = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const t = Math.max(0, y - SHADE) * (w + 1);
    const b = Math.min(h, y + SHADE) * (w + 1);
    for (let x = 0; x < w; x++) {
      const l = Math.max(0, x - SHADE);
      const r = Math.min(w, x + SHADE);
      const mean = (sum[b + r] - sum[t + r] - sum[b + l] + sum[t + l]) / (((b - t) / (w + 1)) * (r - l));
      if (gray[y * w + x] < mean * DARK) px[y * w + x] = 1;
    }
  }
  return { px, w, h };
}

export function fillOf(gray: ArrayLike<number>, { px, w, h }: Ink): Ink {
  return { px: px.map((v, i) => (v || gray[i] < FILL ? 1 : 0)), w, h };
}

export function skewOf({ px, w, h }: Ink): number {
  let top = 0;
  let best = 0;
  for (let a = -SKEW_MAX; a <= SKEW_MAX; a += SKEW_STEP) {
    const k = Math.tan((a * Math.PI) / 180);
    const rows = new Float64Array(h * 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x += 2) if (px[y * w + x]) rows[Math.min(h * 3 - 1, Math.max(0, Math.round(y - x * k + h)))]++;
    const s = rows.reduce((q, v) => q + v * v, 0);
    if (s > top || (s === top && Math.abs(a) < Math.abs(best))) {
      top = s;
      best = a;
    }
  }
  return best;
}

export function thickOf({ px, w, h }: Ink, k: number): Ink {
  const keep = (tall: boolean): Uint8Array => {
    const out = new Uint8Array(w * h);
    const lines = tall ? w : h;
    const len = tall ? h : w;
    const step = tall ? w : 1;
    for (let a = 0; a < lines; a++) {
      const base = tall ? a : a * w;
      let from = -1;
      for (let q = 0; q <= len; q++) {
        const on = q < len && px[base + q * step] === 1;
        if (on && from < 0) from = q;
        if (on || from < 0) continue;
        if (q - from >= k) for (let z = from; z < q; z++) out[base + z * step] = 1;
        from = -1;
      }
    }
    return out;
  };
  const a = keep(true);
  const b = keep(false);
  return { px: a.map((v, i) => v & b[i]), w, h };
}

function runsOf({ px, w, h }: Ink, tall: boolean): Uint16Array {
  const out = new Uint16Array(w * h);
  const [lines, len, step] = tall ? [w, h, w] : [h, w, 1];
  for (let a = 0; a < lines; a++) {
    const base = tall ? a : a * w;
    for (let q = 0; q < len; q++) {
      if (!px[base + q * step]) continue;
      let to = q;
      while (to < len && px[base + to * step]) to++;
      for (let z = q; z < to; z++) out[base + z * step] = to - q;
      q = to;
    }
  }
  return out;
}

interface Sums {
  down: Uint16Array;
  across: Uint16Array;
}

const sumsOf = ({ px, w, h }: Ink): Sums => {
  const down = new Uint16Array((h + 1) * w);
  const across = new Uint16Array(h * (w + 1));
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      down[(j + 1) * w + i] = down[j * w + i] + px[j * w + i];
      across[j * (w + 1) + i + 1] = across[j * (w + 1) + i] + px[j * w + i];
    }
  }
  return { down, across };
};

const sumsKept = new WeakMap<Ink, Sums>();

const inkSums = (ink: Ink): Sums => {
  const was = sumsKept.get(ink);
  if (was) return was;
  const made = sumsOf(ink);
  sumsKept.set(ink, made);
  return made;
};

interface Edges {
  any: Uint8Array;
  up: Uint16Array;
  down: Uint16Array;
}

function edgesOf(ink: Ink, need: number): { need: number; v: Edges; h: Edges } {
  const { w, h } = ink;
  const [tall, wide] = [runsOf(ink, true), runsOf(ink, false)];
  const scan = (vert: boolean): Edges => {
    const [max, step] = vert ? [w, 1] : [h, w];
    const [along, cross] = vert ? [tall, wide] : [wide, tall];
    const on = (i: number): boolean => along[i] >= need && along[i] > cross[i];
    const out: Edges = { any: new Uint8Array(max), up: new Uint16Array(max), down: new Uint16Array(max) };
    for (let i = 0; i < w * h; i++) {
      if (!on(i)) continue;
      const c = vert ? i % w : Math.floor(i / w);
      out.any[c] = 1;
      if (c > 0 && !on(i - step)) out.up[c]++;
      if (c < max - 1 && !on(i + step)) out.down[c]++;
    }
    return out;
  };
  return { need, v: scan(true), h: scan(false) };
}

const edgesKept = new WeakMap<Ink, ReturnType<typeof edgesOf>>();

const inkEdges = (ink: Ink, need: number): ReturnType<typeof edgesOf> => {
  const was = edgesKept.get(ink);
  if (was?.need === need) return was;
  const made = edgesOf(ink, need);
  edgesKept.set(ink, made);
  return made;
};

export function bridgeOf(ink: Ink, gap: number, run: number, gray?: ArrayLike<number>): Ink {
  const { px, w, h } = ink;
  const out = Uint8Array.from(px);
  const fill = (tall: boolean): void => {
    const own = runsOf(ink, tall);
    const [lines, len, base, step] = tall ? [h, w, w, 1] : [w, h, 1, w];
    for (let a = 0; a < lines; a++) {
      let last = -1;
      let sum = 0;
      for (let q = 0; q < len; q++) {
        const i = a * base + q * step;
        if (!px[i]) {
          sum += gray?.[i] ?? 0;
          continue;
        }
        const n = q - last - 1;
        const tinted = sum < TINT * n;
        sum = 0;
        if (last >= 0 && n > 0 && n < gap && tinted && own[i] >= run && own[a * base + last * step] >= run) for (let z = last + 1; z < q; z++) out[a * base + z * step] = 1;
        last = q;
      }
    }
  };
  fill(true);
  fill(false);
  return { px: out, w, h };
}

export function findRect(ink: Ink, x: number, y: number, min: number, closed = ink): Rect | null {
  const { w, h } = ink;
  const sx = Math.round(x);
  const sy = Math.round(y);
  if (sx < 1 || sy < 1 || sx >= w - 1 || sy >= h - 1) return null;
  const need = min * RUN_SHARE;
  const corner = Math.max(2, Math.round(min * CORNER_SHARE));
  const own = inkSums(ink);
  const shut = inkSums(closed);
  const edges = inkEdges(ink, need);
  const wall = (vert: boolean, c: number, a: number, b: number): boolean => {
    const count = ({ down, across }: Sums, q: number, m: number, n: number): number => (vert ? down[(n + 1) * w + q] - down[m * w + q] : across[q * (w + 1) + n + 1] - across[q * (w + 1) + m]);
    const len = b - a + 1;
    for (let q = Math.max(0, c - SLACK); q <= Math.min((vert ? w : h) - 1, c + SLACK); q++) {
      const part = count(own, q, a, b) / len;
      if (part <= SIDE_SHARE && (part <= OWN_SHARE || count(shut, q, a, b) / len <= CLOSED_SHARE)) continue;
      if (count(own, q, a, a + corner) > corner / 2 || count(own, q, b - corner, b) > corner / 2) return true;
    }
    return false;
  };
  const sides = (vert: boolean, from: number, d: 1 | -1): number[] => {
    const { any, up, down } = vert ? edges.v : edges.h;
    const face = d > 0 ? up : down;
    const out: number[] = [];
    let was = true;
    for (let c = from; c > 0 && c < any.length - 1 && out.length < LINES_MAX; c += d) {
      if (any[c] && (!was || face[c] >= need)) out.push(c);
      was = any[c] === 1;
    }
    return out;
  };
  const [ls, rs, ts, bs] = [sides(true, sx, -1), sides(true, sx, 1), sides(false, sy, -1), sides(false, sy, 1)];
  let best: Rect | null = null;
  let area = Infinity;
  for (const l of ls) {
    for (const r of rs) {
      if (r - l < min) continue;
      for (const t of ts) {
        for (const b of bs) {
          const s = (r - l) * (b - t);
          if (b - t < min || s >= area) continue;
          if (!wall(true, l, t, b) || !wall(true, r, t, b) || !wall(false, t, l, r) || !wall(false, b, l, r)) continue;
          area = s;
          best = [l + 1, t + 1, r, b];
        }
      }
    }
  }
  return best;
}

export function findGap({ px, w, h }: Ink, wall: Pick<Edge, 'x' | 'y' | 'ux' | 'uy' | 'nx' | 'ny' | 'len'>, along: number, reach: number, depth: number): [number, number] | null {
  const solid = (t: number): boolean => {
    for (let d = 1; d <= depth; d++) {
      const x = Math.round(wall.x + wall.ux * t + wall.nx * d);
      const y = Math.round(wall.y + wall.uy * t + wall.ny * d);
      if (x >= 0 && y >= 0 && x < w && y < h && px[y * w + x]) return true;
    }
    return false;
  };
  const lo = Math.round(-reach);
  const hi = Math.round(wall.len + reach);
  const p = Math.round(along);
  if (p < lo || p > hi || solid(p)) return null;
  let from = p;
  let to = p;
  while (from > lo && !solid(from - 1)) from--;
  while (to < hi && !solid(to + 1)) to++;
  return from === lo || to === hi ? null : [from, to + 1];
}

export interface WallInks {
  raw: Ink;
  thick: Ink;
  solid: Ink;
  walls: Ink;
  closed: Ink;
  drawn: boolean;
  min: number;
}

const longInk = (ink: Ink, need: number): number => {
  const [a, b] = [runsOf(ink, true), runsOf(ink, false)];
  let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] >= need || b[i] >= need) n++;
  return n;
};

export function wallInks(gray: ArrayLike<number>, raw: Ink, mm: number): WallInks {
  const k = Math.max(3, Math.round(WALL_MM / mm));
  const full = fillOf(gray, raw);
  const pair = (tint?: ArrayLike<number>): Ink => thickOf(bridgeOf(full, PAIR_MM / mm, PAIR_RUN_MM / mm, tint), k);
  const solid = thickOf(full, k);
  const min = ROOM_MM / mm;
  return { raw, thick: thickOf(raw, k), solid, walls: pair(gray), closed: pair(), drawn: longInk(solid, min) < longInk(raw, min) * LINE_SHARE, min };
}

export const roomIn = (s: WallInks, x: number, y: number): Rect | null => findRect(s.walls, x, y, s.min, s.closed) ?? findRect(s.thick, x, y, s.min) ?? findRect(s.raw, x, y, s.min);
