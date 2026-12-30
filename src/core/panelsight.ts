export interface Picture {
  w: number;
  h: number;
  px: Uint8ClampedArray;
}

export interface Word {
  t: string;
  p: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Reading {
  data: Float32Array;
  steps: number;
  signs: number;
}

export interface TextNets {
  find: (x: Float32Array, w: number, h: number) => Promise<Float32Array>;
  read: (x: Float32Array, w: number) => Promise<Reading>;
}

export interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
  a: number;
}

type Box = [number, number, number, number];

const CELL = 32;
const TILE = 960;
const LAP = 128;
const LONG = 2600;
const ZOOM = 2;
const INK = 0.3;
const SURE = 0.5;
const GROW = 1.6;
const SMALLEST = 12;
const TILT = Math.PI / 5;
const TALL = 1.4;
const LINE = 48;
const LINE_MAX = 480;
const WORD = 0.5;
const MEAN = [0.406, 0.456, 0.485];
const DEV = [0.225, 0.224, 0.229];

const at = (s: Picture, x: number, y: number, c: number): number => {
  const px = Math.min(s.w - 1, Math.max(0, x));
  const py = Math.min(s.h - 1, Math.max(0, y));
  const i = Math.min(s.w - 2, Math.floor(px));
  const j = Math.min(s.h - 2, Math.floor(py));
  if (i < 0 || j < 0) return s.px[(Math.floor(py) * s.w + Math.floor(px)) * 4 + c];
  const [fx, fy] = [px - i, py - j];
  const o = (j * s.w + i) * 4 + c;
  const n = o + s.w * 4;
  return (s.px[o] * (1 - fx) + s.px[o + 4] * fx) * (1 - fy) + (s.px[n] * (1 - fx) + s.px[n + 4] * fx) * fy;
};

export function shrunk(s: Picture, k: number): Picture {
  if (k >= 1) return s;
  const [w, h] = [Math.max(1, Math.round(s.w * k)), Math.max(1, Math.round(s.h * k))];
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const [y0, y1] = [Math.floor((y * s.h) / h), Math.max(Math.floor((y * s.h) / h) + 1, Math.floor(((y + 1) * s.h) / h))];
    for (let x = 0; x < w; x++) {
      const [x0, x1] = [Math.floor((x * s.w) / w), Math.max(Math.floor((x * s.w) / w) + 1, Math.floor(((x + 1) * s.w) / w))];
      let [r, g, b] = [0, 0, 0];
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
        const o = (j * s.w + i) * 4;
        r += s.px[o];
        g += s.px[o + 1];
        b += s.px[o + 2];
      }
      const n = (y1 - y0) * (x1 - x0);
      px.set([r / n, g / n, b / n, 255], (y * w + x) * 4);
    }
  }
  return { w, h, px };
}

export function blobsOf(map: Float32Array, w: number, h: number): Spot[] {
  const seen = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  const out: Spot[] = [];
  for (let s = 0; s < map.length; s++) {
    if (seen[s] || map[s] < INK) continue;
    let [head, tail] = [0, 0];
    queue[tail++] = s;
    seen[s] = 1;
    let [sx, sy, sum] = [0, 0, 0];
    while (head < tail) {
      const p = queue[head++];
      const x = p % w;
      const y = (p - x) / w;
      sx += x;
      sy += y;
      sum += map[p];
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
        if (q >= 0 && !seen[q] && map[q] >= INK) {
          seen[q] = 1;
          queue[tail++] = q;
        }
      }
    }
    if (tail < SMALLEST || sum / tail < SURE) continue;
    const [cx, cy] = [sx / tail, sy / tail];
    let [xx, yy, xy] = [0, 0, 0];
    for (let i = 0; i < tail; i++) {
      const dx = (queue[i] % w) - cx;
      const dy = Math.floor(queue[i] / w) - cy;
      xx += dx * dx;
      yy += dy * dy;
      xy += dx * dy;
    }
    const turn = 0.5 * Math.atan2(2 * xy, xx - yy);
    const a = xx > yy * 1.3 && Math.abs(turn) <= TILT ? turn : 0;
    const [c, n] = [Math.cos(a), Math.sin(a)];
    let [u0, u1, v0, v1] = [1e9, -1e9, 1e9, -1e9];
    for (let i = 0; i < tail; i++) {
      const dx = (queue[i] % w) - cx;
      const dy = Math.floor(queue[i] / w) - cy;
      const u = dx * c + dy * n;
      const v = dy * c - dx * n;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    const [bw, bh] = [u1 - u0 + 1, v1 - v0 + 1];
    const pad = (bw * bh * GROW) / (2 * (bw + bh));
    const [mu, mv] = [(u0 + u1) / 2, (v0 + v1) / 2];
    out.push({ x: cx + mu * c - mv * n + 0.5, y: cy + mu * n + mv * c + 0.5, w: bw + pad * 2, h: bh + pad * 2, a });
  }
  return out;
}

export function lineOf(s: Picture, b: Spot): { x: Float32Array; w: number } {
  const w = Math.min(LINE_MAX, Math.max(16, Math.round((b.w / b.h) * LINE)));
  const x = new Float32Array(3 * LINE * w);
  const [c, n] = [Math.cos(b.a), Math.sin(b.a)];
  for (let j = 0; j < LINE; j++) for (let i = 0; i < w; i++) {
    const u = ((i + 0.5) / w - 0.5) * b.w;
    const v = ((j + 0.5) / LINE - 0.5) * b.h;
    const [px, py] = [b.x + u * c - v * n - 0.5, b.y + u * n + v * c - 0.5];
    for (let k = 0; k < 3; k++) x[(k * LINE + j) * w + i] = at(s, px, py, 2 - k) / 127.5 - 1;
  }
  return { x, w };
}

export function textOf({ data, steps, signs }: Reading, dict: readonly string[]): { t: string; p: number } {
  let [t, p, n, last] = ['', 0, 0, 0];
  for (let s = 0; s < steps; s++) {
    let best = 0;
    for (let c = 1; c < signs; c++) if (data[s * signs + c] > data[s * signs + best]) best = c;
    if (best && best !== last) {
      t += dict[best - 1] ?? ' ';
      p += data[s * signs + best];
      n++;
    }
    last = best;
  }
  return { t: t.trim(), p: n ? p / n : 0 };
}

const cuts = (from: number, to: number): [number, number][] => {
  const len = to - from;
  if (len <= TILE) return [[from, to]];
  const n = Math.ceil((len - LAP) / (TILE - LAP));
  const step = (len - TILE) / (n - 1);
  return Array.from({ length: n }, (_, i) => [Math.round(from + i * step), Math.round(from + i * step) + TILE]);
};

async function blobsIn(nets: TextNets, s: Picture, [l, t, r, b]: Box, zoom: number): Promise<Spot[]> {
  const [w, h] = [Math.round((r - l) * zoom), Math.round((b - t) * zoom)];
  const [W, H] = [Math.ceil(w / CELL) * CELL, Math.ceil(h / CELL) * CELL];
  const x = new Float32Array(3 * W * H);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let c = 0; c < 3; c++) {
    x[(c * H + j) * W + i] = (at(s, l + (i + 0.5) / zoom - 0.5, t + (j + 0.5) / zoom - 0.5, 2 - c) / 255 - MEAN[c]) / DEV[c];
  }
  return blobsOf(await nets.find(x, W, H), W, H).map(q => ({ x: l + q.x / zoom, y: t + q.y / zoom, w: q.w / zoom, h: q.h / zoom, a: q.a }));
}

const covers = (a: Spot, b: Spot): boolean => {
  const w = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
  const h = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
  return w > 0 && h > 0 && w * h > 0.5 * Math.min(a.w * a.h, b.w * b.h);
};

export async function wordsOf(nets: TextNets, photo: Picture, dict: readonly string[], onStep: (share: number) => void = () => undefined): Promise<{ words: Word[]; w: number; h: number }> {
  const s = shrunk(photo, LONG / Math.max(photo.w, photo.h));
  const long = Math.max(s.w, s.h);
  const zoom = Math.min(ZOOM, Math.max(1, TILE * 1.6 / long));
  const tiles: Box[] = [];
  for (const [t, b] of cuts(0, Math.round(s.h * zoom))) for (const [l, r] of cuts(0, Math.round(s.w * zoom))) tiles.push([l / zoom, t / zoom, r / zoom, b / zoom]);
  const all: Spot[] = [];
  for (const [i, tile] of tiles.entries()) {
    all.push(...await blobsIn(nets, s, tile, zoom));
    onStep((0.7 * (i + 1)) / tiles.length);
  }
  all.sort((a, b) => b.w * b.h - a.w * a.h);
  const kept: Spot[] = [];
  for (const b of all) if (b.h <= b.w * TALL && !kept.some(k => covers(k, b))) kept.push(b);
  const words: Word[] = [];
  for (const [i, b] of kept.entries()) {
    const line = lineOf(s, b);
    const { t, p } = textOf(await nets.read(line.x, line.w), dict);
    if (t && p >= WORD) words.push({ t, p, x: b.x, y: b.y, w: b.w, h: b.h });
    onStep(0.7 + (0.3 * (i + 1)) / kept.length);
  }
  return { words, w: s.w, h: s.h };
}
