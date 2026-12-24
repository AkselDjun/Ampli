import type { Rect } from './roomplan';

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
const LINES_MAX = 40;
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

export function findRect({ px, w, h }: Ink, x: number, y: number, min: number): Rect | null {
  const sx = Math.round(x);
  const sy = Math.round(y);
  if (sx < 1 || sy < 1 || sx >= w - 1 || sy >= h - 1) return null;
  const down = new Uint16Array((h + 1) * w);
  const across = new Uint16Array(h * (w + 1));
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      down[(j + 1) * w + i] = down[j * w + i] + px[j * w + i];
      across[j * (w + 1) + i + 1] = across[j * (w + 1) + i] + px[j * w + i];
    }
  }
  const share = (count: (c: number) => number, c: number, max: number, len: number): number => {
    let n = 0;
    for (let d = -SLACK; d <= SLACK; d++) if (c + d >= 0 && c + d < max) n = Math.max(n, count(c + d));
    return n / len;
  };
  const wallV = (c: number, a: number, b: number): boolean => share(q => down[(b + 1) * w + q] - down[a * w + q], c, w, b - a + 1) > SIDE_SHARE;
  const wallH = (c: number, a: number, b: number): boolean => share(q => across[q * (w + 1) + b + 1] - across[q * (w + 1) + a], c, h, b - a + 1) > SIDE_SHARE;
  const long = (len: number, on: (q: number) => boolean): boolean => {
    let n = 0;
    for (let q = 0; q < len; q++) {
      n = on(q) ? n + 1 : 0;
      if (n >= min * RUN_SHARE) return true;
    }
    return false;
  };
  const cols = Array.from({ length: w }, (_x, c) => long(h, q => px[q * w + c] === 1));
  const rows = Array.from({ length: h }, (_x, c) => long(w, q => px[c * w + q] === 1));
  const scan = (on: boolean[], from: number, d: 1 | -1): number[] => {
    const out: number[] = [];
    for (let c = from; c > 0 && c < on.length - 1 && out.length < LINES_MAX; c += d) if (on[c] && !on[c - d]) out.push(c);
    return out;
  };
  const [ls, rs, ts, bs] = [scan(cols, sx, -1), scan(cols, sx, 1), scan(rows, sy, -1), scan(rows, sy, 1)];
  let best: Rect | null = null;
  let area = Infinity;
  for (const l of ls) {
    for (const r of rs) {
      if (r - l < min) continue;
      for (const t of ts) {
        for (const b of bs) {
          const s = (r - l) * (b - t);
          if (b - t < min || s >= area) continue;
          if (!wallV(l, t, b) || !wallV(r, t, b) || !wallH(t, l, r) || !wallH(b, l, r)) continue;
          area = s;
          best = [l + 1, t + 1, r, b];
        }
      }
    }
  }
  return best;
}

export function findGap({ px, w, h }: Ink, tall: boolean, at: number, along: number, a: number, b: number, depth: number): [number, number] | null {
  const len = tall ? h : w;
  const max = tall ? w : h;
  const solid = (q: number): boolean => {
    for (let d = 1; d <= Math.abs(depth); d++) {
      const c = Math.round(at) + Math.sign(depth) * d;
      if (c >= 0 && c < max && px[tall ? q * w + c : c * w + q]) return true;
    }
    return false;
  };
  const lo = Math.max(0, Math.round(a));
  const hi = Math.min(len - 1, Math.round(b));
  const p = Math.round(along);
  if (p < lo || p > hi || solid(p)) return null;
  let from = p;
  let to = p;
  while (from > lo && !solid(from - 1)) from--;
  while (to < hi && !solid(to + 1)) to++;
  return from === lo || to === hi ? null : [from, to + 1];
}
