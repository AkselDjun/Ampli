import type { Frame, Found, Seen } from '../../core/planfind';
import { findPlan, inkOfPlan, planFrame } from '../../core/planfind';
import type { Shade } from '../../core/planswing';
import { leafOf } from '../../core/planswing';
import type { Warp } from '../../core/planlean';
import { leanOf, mixed, spotAt, undone } from '../../core/planlean';
import { strokesOf } from '../../core/wallshape';

export type LookStep = 'load' | 'find' | 'flat' | 'walls';
export type BadShot = 'small' | 'dark' | 'blur' | 'none';

export interface Looked {
  image: Blob | null;
  w: number;
  h: number;
  found: Found;
  bad?: BadShot;
  turned: boolean;
  warp: Warp;
  from: [number, number];
}

export type Net = (x: Float32Array, w: number, h: number) => Promise<Float32Array>;

const FIRST = 768;
const FINE = 960;
const CELL = 32;
const ZOOM = 2.5;
const FULL = 0.75;
const WHOLE = 0.88;
const PAD = 0.12;
const OUT = 2000;
const LEAN_MIN = 0.006;
const LEAN_MAX = 0.6;
const SMALL = 420;
const DARK = 60;
const FLAT = 40;
const SOFT = 0.16;
const QUALITY = 0.85;

type Ctx = OffscreenCanvasRenderingContext2D;

function sheet(w: number, h: number): Ctx {
  const ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('no canvas');
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}

async function look(net: Net, src: OffscreenCanvas, [l, t, r, b]: Frame, side: number): Promise<Seen & { z: number; shade: Shade }> {
  const z = Math.min(ZOOM, side / Math.max(r - l, b - t));
  const [w, h] = [Math.max(CELL, Math.round((r - l) * z)), Math.max(CELL, Math.round((b - t) * z))];
  const [W, H] = [Math.ceil(w / CELL) * CELL, Math.ceil(h / CELL) * CELL];
  const ctx = sheet(w, h);
  let from: OffscreenCanvas = src;
  let box = [l, t, r - l, b - t] as const;
  for (let k = 2; (r - l) / k > w * 1.2; k *= 2) {
    const half = sheet(Math.round((r - l) / k), Math.round((b - t) / k));
    half.drawImage(from, ...box, 0, 0, half.canvas.width, half.canvas.height);
    from = half.canvas;
    box = [0, 0, from.width, from.height];
  }
  ctx.drawImage(from, ...box, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const x = new Float32Array(3 * W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = (Math.min(j, h - 1) * w + Math.min(i, w - 1)) * 4;
    for (let c = 0; c < 3; c++) x[(c * H + j) * W + i] = data[p + c] / 127.5 - 1;
  }
  const y = await net(x, W, H);
  const n = W * H;
  const shade = new Uint8Array(w * h);
  for (let i = 0; i < shade.length; i++) shade[i] = Math.round(data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114);
  const [wall, door, win] = [new Uint8Array(w * h), new Uint8Array(w * h), new Uint8Array(w * h)];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const p = j * W + i;
    const e = [0, 1, 2, 3].map(c => Math.exp(y[c * n + p]));
    const sum = e[0] + e[1] + e[2] + e[3];
    const o = j * w + i;
    wall[o] = Math.round((e[1] / sum) * 255);
    door[o] = Math.round((e[2] / sum) * 255);
    win[o] = Math.round((e[3] / sum) * 255);
  }
  return { w, h, wall, door, win, z, shade: { w, h, px: shade } };
}

function shotOf(src: OffscreenCanvas, [l, t, r, b]: Frame): BadShot | undefined {
  const k = Math.min(1, 900 / Math.max(r - l, b - t));
  const [w, h] = [Math.max(8, Math.round((r - l) * k)), Math.max(8, Math.round((b - t) * k))];
  const ctx = sheet(w, h);
  ctx.drawImage(src, l, t, r - l, b - t, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const g = new Float32Array(w * h);
  const bars = new Uint32Array(256);
  for (let i = 0; i < g.length; i++) {
    g[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
    bars[Math.round(g[i])]++;
  }
  const at = (share: number): number => {
    let n = share * g.length;
    for (let v = 0; v < 256; v++) if ((n -= bars[v]) <= 0) return v;
    return 255;
  };
  const [ink, paper] = [at(0.01), at(0.8)];
  if (paper < DARK || paper - ink < FLAT) return 'dark';
  const steep: number[] = [];
  for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) {
    const i = y * w + x;
    steep.push(Math.hypot(g[i + 1] - g[i - 1], g[i + w] - g[i - w]));
  }
  steep.sort((a, c) => a - c);
  if (steep[Math.floor(steep.length * 0.985)] / (paper - ink) < SOFT) return 'blur';
  return Math.max(r - l, b - t) < SMALL ? 'small' : undefined;
}

function redraw(src: OffscreenCanvas, warp: Warp | null, box: Frame): OffscreenCanvas {
  const [bw, bh] = [box[2] - box[0], box[3] - box[1]];
  const k = Math.min(1, OUT / Math.max(bw, bh));
  const [w, h] = [Math.round(bw * k), Math.round(bh * k)];
  const ctx = sheet(w, h);
  if (!warp) {
    ctx.drawImage(src, ...[box[0], box[1], bw, bh] as const, 0, 0, w, h);
    return ctx.canvas;
  }
  const back = mixed(undone(warp), [1 / k, 0, box[0], 0, 1 / k, box[1], 0, 0, 1]);
  const [sw, sh] = [src.width, src.height];
  const from = (src.getContext('2d') as Ctx).getImageData(0, 0, sw, sh).data;
  const out = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [u, v] = spotAt(back, x + 0.5, y + 0.5);
    const [px, py] = [Math.min(sw - 1.001, Math.max(0, u - 0.5)), Math.min(sh - 1.001, Math.max(0, v - 0.5))];
    const [i, j] = [Math.floor(px), Math.floor(py)];
    const [fx, fy] = [px - i, py - j];
    const a = (j * sw + i) * 4;
    const o = (y * w + x) * 4;
    const blank = u < -2 || v < -2 || u > sw + 2 || v > sh + 2;
    for (let c = 0; c < 3; c++) {
      out.data[o + c] = blank ? 255 : (from[a + c] * (1 - fx) + from[a + 4 + c] * fx) * (1 - fy) + (from[a + sw * 4 + c] * (1 - fx) + from[a + sw * 4 + 4 + c] * fx) * fy;
    }
    out.data[o + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
  return ctx.canvas;
}

const grown = ([l, t, r, b]: Frame, pad: number, w: number, h: number): Frame => {
  const p = Math.round(Math.max(r - l, b - t) * pad);
  return [Math.max(0, Math.floor(l - p)), Math.max(0, Math.floor(t - p)), Math.min(w, Math.ceil(r + p)), Math.min(h, Math.ceil(b + p))];
};

export async function readShot(net: Net, bmp: ImageBitmap, onStep: (s: LookStep) => void): Promise<Looked> {
  const src = sheet(bmp.width, bmp.height);
  src.fillStyle = '#fff';
  src.fillRect(0, 0, bmp.width, bmp.height);
  src.drawImage(bmp, 0, 0);
  const cv = src.canvas;
  let area: Frame = [0, 0, cv.width, cv.height];
  onStep('find');
  let s = await look(net, cv, area, FIRST);
  for (let n = 0; n < 2; n++) {
    const [l, t, r, b] = planFrame(s);
    if (Math.max(r - l, b - t) >= FULL * Math.max(s.w, s.h)) break;
    area = [area[0] + l / s.z, area[1] + t / s.z, area[0] + r / s.z, area[1] + b / s.z].map(Math.round) as Frame;
    s = await look(net, cv, area, FIRST);
  }
  const tight = planFrame(s);
  const frame: Frame = [area[0] + tight[0] / s.z, area[1] + tight[1] / s.z, area[0] + tight[2] / s.z, area[1] + tight[3] / s.z];
  onStep('flat');
  const long = Math.max(tight[2] - tight[0], tight[3] - tight[1]);
  const lines = strokesOf(inkOfPlan(s), Math.max(1.5, long / 300), long / 14).map(q => q.map((v, i) => area[i % 2] + v / s.z) as typeof q);
  const lean = leanOf(lines, cv.width, cv.height);
  const warp = lean && lean.shift > LEAN_MIN && lean.shift < LEAN_MAX ? lean.warp : null;
  const spots = warp ? [[0, 1], [2, 1], [2, 3], [0, 3]].map(([i, j]) => spotAt(warp, frame[i], frame[j])) : [];
  const flat: Frame = warp ? [Math.min(...spots.map(q => q[0])), Math.min(...spots.map(q => q[1])), Math.max(...spots.map(q => q[0])), Math.max(...spots.map(q => q[1]))] : frame;
  const box = warp ? grown(flat, PAD, 1e6, 1e6) : grown(flat, PAD, cv.width, cv.height);
  if (warp) {
    const p = Math.round(Math.max(flat[2] - flat[0], flat[3] - flat[1]) * PAD);
    [box[0], box[1]] = [Math.floor(flat[0]) - p, Math.floor(flat[1]) - p];
  }
  const same = !warp && box[2] - box[0] >= WHOLE * cv.width && box[3] - box[1] >= WHOLE * cv.height;
  const out = same ? cv : redraw(cv, warp, box);
  onStep('walls');
  const k = same ? 1 : out.width / (box[2] - box[0]);
  const at: Frame = same ? frame : [(flat[0] - box[0]) * k, (flat[1] - box[1]) * k, (flat[2] - box[0]) * k, (flat[3] - box[1]) * k];
  const near = at.map((v, i) => Math.round(Math.min(i % 2 ? out.height : out.width, Math.max(0, v)))) as Frame;
  const last = await look(net, out, near, FINE);
  const got = findPlan(last);
  const back = (v: number, i: number): number => near[i % 2] + v / last.z;
  const found: Found = {
    rooms: got.rooms.map(q => q.map(back)),
    open: got.open,
    holes: got.holes.map(q => ({ ...q, x: back(q.x, 0), y: back(q.y, 1), len: q.len / last.z, thick: q.thick / last.z, leaf: leafOf(last.shade, q) })),
    passes: got.passes.map(q => ({ ...q, x: back(q.x, 0), y: back(q.y, 1), len: q.len / last.z })),
    mm: got.mm * last.z
  };
  const poor = shotOf(out, near);
  const moved = mixed([k, 0, same ? 0 : -box[0] * k, 0, k, same ? 0 : -box[1] * k, 0, 0, 1], warp ?? [1, 0, 0, 0, 1, 0, 0, 0, 1]);
  return {
    image: same ? null : await out.convertToBlob({ type: 'image/jpeg', quality: QUALITY }),
    w: out.width,
    h: out.height,
    found,
    turned: !!warp,
    warp: moved,
    from: [cv.width, cv.height],
    ...(found.rooms.length ? (poor === 'blur' || poor === 'small' ? { bad: poor } : {}) : { bad: poor ?? 'none' })
  };
}
