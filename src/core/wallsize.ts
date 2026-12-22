import type { Trace, WallRef } from './types';

export const PLACE_ERR_MAX = 50;
export const LEN_ERR_MAX = 100;
export const TAP_SIGMA = 1.5;

const TILT = 0.1;
const FLAT_SINE = 0.05;

type Pt = [number, number];

export interface Plane {
  toWall: (x: number, y: number) => Pt | null;
  toPhoto: (x: number, y: number) => Pt | null;
}

export interface SegSize {
  dir: 'h' | 'v' | 'o';
  len: number;
  lenErr: number;
  at?: number;
  atErr?: number;
}

function solve(m: number[][]): number[] | null {
  const n = m.length;
  for (let c = 0; c < n; c++) {
    let best = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[best][c])) best = r;
    if (Math.abs(m[best][c]) < 1e-9) return null;
    [m[c], m[best]] = [m[best], m[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const k = m[r][c] / m[c][c];
      if (k) for (let j = c; j <= n; j++) m[r][j] -= k * m[c][j];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

function mapping(from: Pt[], to: Pt[]): ((x: number, y: number) => Pt | null) | null {
  const h = solve(from.flatMap(([x, y], i) => {
    const [u, v] = to[i];
    return [[x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]];
  }));
  if (!h) return null;
  const depth = (x: number, y: number) => h[6] * x + h[7] * y + 1;
  const front = Math.sign(depth(...from[0]));
  return (x, y) => {
    const d = depth(x, y) * front;
    if (d < 1e-6) return null;
    return [(h[0] * x + h[1] * y + h[2]) / d * front, (h[3] * x + h[4] * y + h[5]) / d * front];
  };
}

const pairs = (pts: number[]): Pt[] => Array.from({ length: Math.floor(pts.length / 2) }, (_x, i) => [pts[i * 2], pts[i * 2 + 1]]);

export function orderCorners(pts: number[]): number[] {
  const list = pairs(pts);
  const cx = list.reduce((s, p) => s + p[0], 0) / list.length;
  const cy = list.reduce((s, p) => s + p[1], 0) / list.length;
  const round = [...list].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  const first = round.reduce((k, p, i) => (p[0] + p[1] < round[k][0] + round[k][1] ? i : k), 0);
  return [...round.slice(first), ...round.slice(0, first)].flat();
}

function convex(pts: number[]): boolean {
  const c = pairs(pts);
  return c.every((p, i) => {
    const q = c[(i + 1) % 4];
    const r = c[(i + 2) % 4];
    const a = [q[0] - p[0], q[1] - p[1]];
    const b = [r[0] - q[0], r[1] - q[1]];
    const size = Math.hypot(a[0], a[1]) * Math.hypot(b[0], b[1]);
    return size > 0 && (a[0] * b[1] - a[1] * b[0]) / size > FLAT_SINE;
  });
}

const CORNERS_LEFT = ['', '1 угол', '2 угла', '3 угла', '4 угла'];

export function refProblem(ref: WallRef): string {
  const left = 4 - Math.floor(ref.pts.length / 2);
  if (left > 0) return 'Отметьте ещё ' + CORNERS_LEFT[left];
  if (!convex(orderCorners(ref.pts))) return 'Углы не похожи на прямоугольник. Поправьте их на фото';
  if (!(ref.w > 0 && ref.h > 0)) return 'Впишите ширину и высоту эталона';
  return '';
}

export function wallPlane(ref: WallRef): Plane | null {
  if (refProblem(ref)) return null;
  const photo = pairs(orderCorners(ref.pts));
  const wall: Pt[] = [[0, ref.h], [ref.w, ref.h], [ref.w, 0], [0, 0]];
  const toWall = mapping(photo, wall);
  const toPhoto = mapping(wall, photo);
  return toWall && toPhoto ? { toWall, toPhoto } : null;
}

export function wallSnap(plane: Plane, prev: Pt, x: number, y: number): Pt {
  const a = plane.toWall(...prev);
  const b = plane.toWall(x, y);
  if (!a || !b) return [x, y];
  return (Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? plane.toPhoto(b[0], a[1]) : plane.toPhoto(a[0], b[1])) ?? [x, y];
}

const lenOf = (a: Pt, b: Pt): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

function sizeOf(plane: Plane | null, seg: number[], dir?: SegSize['dir']): { len: number; at: number; dir: SegSize['dir'] } | null {
  const a = plane?.toWall(seg[0], seg[1]);
  const b = plane?.toWall(seg[2], seg[3]);
  if (!a || !b) return null;
  const dx = Math.abs(b[0] - a[0]);
  const dy = Math.abs(b[1] - a[1]);
  const d = dir ?? (dy <= dx * TILT ? 'h' : dx <= dy * TILT ? 'v' : 'o');
  return { len: lenOf(a, b), at: d === 'h' ? (a[1] + b[1]) / 2 : d === 'v' ? (a[0] + b[0]) / 2 : 0, dir: d };
}

const shift = (v: number[], i: number): number[] => v.map((x, k) => (k === i ? x + TAP_SIGMA : x));

export function traceSegs(t: Trace, ref: WallRef): SegSize[] {
  const plane = wallPlane(ref);
  if (!plane) return [];
  const pts = orderCorners(ref.pts);
  const shaken = pts.map((_v, i) => wallPlane({ ...ref, pts: shift(pts, i) }));
  const out: SegSize[] = [];
  for (let i = 0; i + 3 < t.pts.length; i += 2) {
    const seg = t.pts.slice(i, i + 4);
    const base = sizeOf(plane, seg);
    if (!base) {
      out.push({ dir: 'o', len: 0, lenErr: Infinity });
      continue;
    }
    const near = [...shaken.map(p => sizeOf(p, seg, base.dir)), ...seg.map((_v, k) => sizeOf(plane, shift(seg, k), base.dir))];
    const spread = (pick: 'len' | 'at') => 2 * Math.sqrt(near.reduce((s, q) => s + (q ? (q[pick] - base[pick]) ** 2 : Infinity), 0));
    out.push({ dir: base.dir, len: base.len, lenErr: spread('len'), ...(base.dir === 'o' ? {} : { at: base.at + (base.dir === 'h' ? ref.up ?? 0 : ref.side ?? 0), atErr: spread('at') }) });
  }
  return out;
}

const metres = (mm: number): string => (Math.max(0, mm) / 1000).toFixed(2).replace('.', ',') + ' м';

const about = (mm: number, err: number): string => metres(mm) + ' ±' + Math.max(1, Math.ceil(err / 10)) + ' см';

function place(s: SegSize, ref: WallRef): string {
  const at = s.at ?? 0;
  const say = (words: string, mm: number) => words + ' ' + about(mm, s.atErr ?? 0);
  if (s.dir === 'h') {
    if (ref.up !== undefined) return say('от пола', at);
    return at < 0 ? say('ниже низа эталона на', -at) : say('выше низа эталона на', at);
  }
  if (ref.side !== undefined) return say('от левого угла стены', at);
  if (at < 0) return say('левее левого края эталона на', -at);
  return at > ref.w ? say('правее правого края эталона на', at - ref.w) : say('правее левого края эталона на', at);
}

const DIR_WORD = { h: 'по горизонтали', v: 'по вертикали', o: 'наклонно' } as const;

export function segText(s: SegSize, ref: WallRef): string {
  const len = s.lenErr <= LEN_ERR_MAX ? ' ' + about(s.len, s.lenErr) : '';
  const at = s.dir !== 'o' && (s.atErr ?? Infinity) <= PLACE_ERR_MAX ? place(s, ref) : '';
  if (s.dir === 'o' ? !len : !at) return 'далеко от эталона, измерьте рулеткой';
  return DIR_WORD[s.dir] + len + (at ? ', ' + at : '');
}

const cm = (mm: number): string => String(Math.round(mm) / 10).replace('.', ',');

export const refText = (ref: WallRef): string => 'прямоугольник ' + cm(ref.w) + ' × ' + cm(ref.h) + ' см';
