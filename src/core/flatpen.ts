import type { P2 } from './flatwalls';

export type V3 = [number, number, number];

export const PAINTS = [
  'white', 'cream', 'grey', 'sage', 'blue', 'tiles',
  'oak', 'walnut', 'ash', 'tile', 'slate', 'marble',
  'ceil', 'top', 'jamb', 'facade', 'glass', 'door', 'entry', 'groove', 'plate', 'detail', 'lamp',
  'wood', 'board', 'fabric', 'linen', 'metal', 'steel', 'ceramic', 'screen', 'leaf', 'rug', 'water',
  'light', 'socket', 'power', 'main', 'shade'
] as const;
export type Paint = (typeof PAINTS)[number];

export const LAYERS = ['floor', 'wall', 'ceil', 'cap', 'cut', 'join', 'glass', 'item', 'mark', 'wire', 'shade'] as const;
export type Layer = (typeof LAYERS)[number];

export const STRIDE = 19;
export const AT = { pos: 0, normal: 3, ctr: 6, host: 9, uv: 11, extra: 13, bake: 17 } as const;

export interface Skin {
  room?: number;
  line?: number;
  ctr?: V3;
  host?: P2;
  grow?: number;
}

export interface Frame {
  o: V3;
  r: V3;
  u: V3;
  f: V3;
}

export interface Piece {
  layer: Layer;
  paint: Paint;
  data: Float32Array;
  n: number;
}

const SIDES = 16;
const less = (v: V3): V3 => [-v[0], -v[1], -v[2]];
const crossOf = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const frameAt = (o: V3, f: P2): Frame => ({ o, r: [f[1], 0, -f[0]], u: [0, 1, 0], f: [f[0], 0, f[1]] });
export const spot = (q: Frame, x: number, y: number, z: number): V3 => [0, 1, 2].map(i => q.o[i] + q.r[i] * x + q.u[i] * y + q.f[i] * z) as V3;

export class Pen {
  private out: number[] = [];
  skin: Skin = {};

  private vert(p: V3, n: V3, ao: number): void {
    const s = this.skin;
    const c = s.ctr ?? p;
    const flat = Math.abs(n[1]) > 0.7;
    this.out.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], s.host?.[0] ?? 0, s.host?.[1] ?? 0,
      flat ? p[0] : p[2] * n[0] - p[0] * n[2], flat ? p[2] : p[1], s.line ?? -1, s.grow ?? 0, s.room ?? -1, ao, 1, 0);
  }

  tri(a: V3, b: V3, c: V3, n: V3 | [V3, V3, V3], ao: [number, number, number] = [1, 1, 1]): void {
    const own = (Array.isArray(n[0]) ? n : [n, n, n]) as [V3, V3, V3];
    const g = crossOf([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
    const mid = [0, 1, 2].map(i => own[0][i] + own[1][i] + own[2][i]);
    const back = g[0] * mid[0] + g[1] * mid[1] + g[2] * mid[2] < 0;
    this.vert(a, own[0], ao[0]);
    this.vert(back ? c : b, own[back ? 2 : 1], ao[back ? 2 : 1]);
    this.vert(back ? b : c, own[back ? 1 : 2], ao[back ? 1 : 2]);
  }

  quad(a: V3, b: V3, c: V3, d: V3, n: V3, ao: [number, number, number, number] = [1, 1, 1, 1]): void {
    this.tri(a, b, c, n, [ao[0], ao[1], ao[2]]);
    this.tri(a, c, d, n, [ao[0], ao[2], ao[3]]);
  }

  box(q: Frame, x: number, y: number, z: number, w: number, h: number, d: number): void {
    const at = (i: number, k: number, m: number): V3 => spot(q, x + (i * w) / 2, y + k * h, z + (m * d) / 2);
    const face = (n: V3, pts: V3[]): void => this.quad(pts[0], pts[1], pts[2], pts[3], n);
    face(q.f, [at(-1, 0, 1), at(1, 0, 1), at(1, 1, 1), at(-1, 1, 1)]);
    face(less(q.f), [at(-1, 0, -1), at(1, 0, -1), at(1, 1, -1), at(-1, 1, -1)]);
    face(q.r, [at(1, 0, -1), at(1, 0, 1), at(1, 1, 1), at(1, 1, -1)]);
    face(less(q.r), [at(-1, 0, -1), at(-1, 0, 1), at(-1, 1, 1), at(-1, 1, -1)]);
    face(q.u, [at(-1, 1, -1), at(1, 1, -1), at(1, 1, 1), at(-1, 1, 1)]);
    face(less(q.u), [at(-1, 0, -1), at(1, 0, -1), at(1, 0, 1), at(-1, 0, 1)]);
  }

  soft(q: Frame, x: number, y: number, z: number, w: number, h: number, d: number, rad = 0.04): void {
    const half: V3 = [w / 2, h / 2, d / 2];
    const r = Math.min(rad, ...half);
    const axes = [q.r, q.u, q.f];
    const mid = spot(q, x, y + h / 2, z);
    const steps = (i: number): number[] => [-half[i], -half[i] + r * 0.3, -half[i] + r, half[i] - r, half[i] - r * 0.3, half[i]].filter((v, k, all) => !k || v - all[k - 1] > 1e-6);
    const make = (p: V3): { p: V3; n: V3 } => {
      const core = p.map((v, i) => Math.min(half[i] - r, Math.max(r - half[i], v)));
      const off = p.map((v, i) => v - core[i]);
      const len = Math.hypot(...off) || 1;
      const n = off.map(v => v / len);
      const at = core.map((v, i) => v + n[i] * r);
      const turn = (v: number[]): V3 => [0, 1, 2].map(k => axes[0][k] * v[0] + axes[1][k] * v[1] + axes[2][k] * v[2]) as V3;
      const g = turn(at);
      return { p: [mid[0] + g[0], mid[1] + g[1], mid[2] + g[2]], n: turn(n) };
    };
    [0, 1, 2].forEach(k => [-1, 1].forEach(sign => {
      const [i, j] = [(k + 1) % 3, (k + 2) % 3];
      const [us, vs] = [steps(i), steps(j)];
      const grid = us.map(a => vs.map(b => {
        const p: V3 = [0, 0, 0];
        p[k] = sign * half[k];
        p[i] = a;
        p[j] = b;
        return make(p);
      }));
      us.slice(1).forEach((_u, a) => vs.slice(1).forEach((_v, b) => {
        const [p1, p2, p3, p4] = [grid[a][b], grid[a + 1][b], grid[a + 1][b + 1], grid[a][b + 1]];
        this.tri(p1.p, p2.p, p3.p, [p1.n, p2.n, p3.n]);
        this.tri(p1.p, p3.p, p4.p, [p1.n, p3.n, p4.n]);
      }));
    }));
  }

  turn(q: Frame, x: number, z: number, rings: [number, number][], wide = 1, sides = SIDES): void {
    const at = (k: number, [rad, y]: [number, number]): V3 => {
      const a = (k / sides) * Math.PI * 2;
      return spot(q, x + Math.cos(a) * rad, y, z + Math.sin(a) * rad * wide);
    };
    rings.slice(1).forEach((hi, i) => {
      const lo = rings[i];
      const [dr, dy] = [hi[0] - lo[0], hi[1] - lo[1]];
      const len = Math.hypot(dr, dy) || 1;
      const nAt = (k: number): V3 => {
        const a = (k / sides) * Math.PI * 2;
        const [s, t, v] = [(Math.cos(a) * dy) / len, -dr / len, (Math.sin(a) * dy) / len];
        return [0, 1, 2].map(j => q.r[j] * s + q.u[j] * t + q.f[j] * v) as V3;
      };
      for (let k = 0; k < sides; k++) {
        if (lo[0] > 1e-6) this.tri(at(k, lo), at(k + 1, lo), at(k + 1, hi), [nAt(k), nAt(k + 1), nAt(k + 1)]);
        if (hi[0] > 1e-6) this.tri(at(k, lo), at(k + 1, hi), at(k, hi), [nAt(k), nAt(k + 1), nAt(k)]);
      }
    });
  }

  done(): { data: Float32Array; n: number } {
    return { data: new Float32Array(this.out), n: this.out.length / STRIDE };
  }
}

export class Kit {
  private pens = new Map<string, { layer: Layer; paint: Paint; pen: Pen }>();
  skin: Skin = {};

  pen(layer: Layer, paint: Paint): Pen {
    const key = layer + paint;
    const was = this.pens.get(key) ?? { layer, paint, pen: new Pen() };
    this.pens.set(key, was);
    was.pen.skin = this.skin;
    return was.pen;
  }

  done(): Piece[] {
    return [...this.pens.values()].map(({ layer, paint, pen }) => ({ layer, paint, ...pen.done() })).filter(p => p.n);
  }
}
