import type { Cable3, Flat3, Mark3, V2, V3, Wall3 } from './flat3d';
import { wallSpot } from './flat3d';

export const PAINTS = ['wall', 'wood', 'tile', 'ceil', 'top', 'jamb', 'glass', 'door', 'groove', 'plate', 'detail', 'lamp', 'light', 'socket', 'power', 'main'] as const;
export type Paint = (typeof PAINTS)[number];

export const STRIDE = 15;
export const CABLE = 0.0065;

export interface Part {
  data: Float32Array;
  n: number;
}

export interface FlatMesh {
  body: Part;
  walls: Part;
  tops: Part;
  glass: Part;
  things: Part;
  wires: Part;
  shades: Part;
}

interface Skin {
  paint: Paint;
  line?: number;
  ctr?: V3;
  host?: V2;
  grow?: number;
}

const DARK = 0.3;
const FADE = 0.5;
const GROOVE = 0.036;
const SIDES = 14;

class Pen {
  private out: number[] = [];

  vert(p: V3, n: V3, shade: number, s: Skin): void {
    const c = s.ctr ?? p;
    this.out.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], s.host?.[0] ?? 0, s.host?.[1] ?? 0, PAINTS.indexOf(s.paint), shade, s.line ?? -1, s.grow ?? 0);
  }

  tri(a: V3, b: V3, c: V3, n: V3, s: Skin, shade: [number, number, number] = [1, 1, 1]): void {
    this.vert(a, n, shade[0], s);
    this.vert(b, n, shade[1], s);
    this.vert(c, n, shade[2], s);
  }

  quad(a: V3, b: V3, c: V3, d: V3, n: V3, s: Skin, shade: [number, number, number, number] = [1, 1, 1, 1]): void {
    this.tri(a, b, c, n, s, [shade[0], shade[1], shade[2]]);
    this.tri(a, c, d, n, s, [shade[0], shade[2], shade[3]]);
  }

  box(c: V3, r: V3, u: V3, n: V3, w: number, h: number, d: number, s: Skin): void {
    const at = (x: number, y: number, z: number): V3 => [0, 1, 2].map(i => c[i] + r[i] * x * w / 2 + u[i] * y * h / 2 + n[i] * z * d) as V3;
    const neg = (v: V3): V3 => [-v[0], -v[1], -v[2]];
    this.quad(at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1), n, s);
    this.quad(at(1, -1, 0), at(-1, -1, 0), at(-1, 1, 0), at(1, 1, 0), neg(n), s);
    this.quad(at(1, -1, 1), at(1, -1, 0), at(1, 1, 0), at(1, 1, 1), r, s);
    this.quad(at(-1, -1, 0), at(-1, -1, 1), at(-1, 1, 1), at(-1, 1, 0), neg(r), s);
    this.quad(at(-1, 1, 1), at(1, 1, 1), at(1, 1, 0), at(-1, 1, 0), u, s);
    this.quad(at(-1, -1, 0), at(1, -1, 0), at(1, -1, 1), at(-1, -1, 1), neg(u), s);
  }

  disc(c: V3, r: V3, u: V3, n: V3, rad: number, d: number, s: Skin): void {
    const at = (k: number, z: number): V3 => {
      const a = (k / SIDES) * Math.PI * 2;
      return [0, 1, 2].map(i => c[i] + (r[i] * Math.cos(a) + u[i] * Math.sin(a)) * rad + n[i] * z) as V3;
    };
    const mid = [0, 1, 2].map(i => c[i] + n[i] * d) as V3;
    for (let k = 0; k < SIDES; k++) {
      this.tri(mid, at(k, d), at(k + 1, d), n, s);
      const a = ((k + 0.5) / SIDES) * Math.PI * 2;
      this.quad(at(k, 0), at(k + 1, 0), at(k + 1, d), at(k, d), [0, 1, 2].map(i => r[i] * Math.cos(a) + u[i] * Math.sin(a)) as V3, s);
    }
  }

  done(): Part {
    return { data: new Float32Array(this.out), n: this.out.length / STRIDE };
  }
}

const cross = (o: V2, a: V2, b: V2): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const turned = (at: V2[]): number => at.reduce((s, p, i) => s + p[0] * at[(i + 1) % at.length][1] - at[(i + 1) % at.length][0] * p[1], 0);

export function triangles(at: V2[]): [V2, V2, V2][] {
  const left = turned(at) > 0 ? [...at] : [...at].reverse();
  const out: [V2, V2, V2][] = [];
  while (left.length > 3) {
    const n = left.length;
    const ear = left.findIndex((p, i) => {
      const a = left[(i + n - 1) % n];
      const b = left[(i + 1) % n];
      return cross(a, p, b) > 1e-9 && !left.some(q => q !== a && q !== p && q !== b && cross(a, p, q) >= 0 && cross(p, b, q) >= 0 && cross(b, a, q) >= 0);
    });
    const i = ear < 0 ? 0 : ear;
    if (ear >= 0) out.push([left[(i + n - 1) % n], left[i], left[(i + 1) % n]]);
    left.splice(i, 1);
  }
  if (left.length === 3 && Math.abs(cross(left[0], left[1], left[2])) > 1e-9) out.push([left[0], left[1], left[2]]);
  return out;
}

const uniq = (v: number[], hi: number): number[] => v.filter(x => x >= 0 && x <= hi).sort((a, b) => a - b).filter((x, i, all) => !i || x - all[i - 1] > 0.001);
const ramp = (d: number): number => 1 - DARK * Math.max(0, 1 - d / FADE) ** 2;

function wallFace(pen: Pen, w: Wall3, h: number, paint: Paint): void {
  const n: V3 = [w.n[0], 0, w.n[1]];
  const xs = uniq([0, FADE / 2, FADE, w.len - FADE, w.len - FADE / 2, w.len, ...w.holes.flatMap(q => [q.x0, q.x1])], w.len);
  const ys = uniq([0, FADE / 2, FADE, h - FADE, h - FADE / 2, h, ...w.holes.flatMap(q => [q.y0, q.y1])], h);
  const shade = (x: number, y: number): number => ramp(Math.min(x, w.len - x)) * ramp(y) * ramp((h - y) * 1.4);
  xs.slice(1).forEach((x1, i) => ys.slice(1).forEach((y1, k) => {
    const [x0, y0] = [xs[i], ys[k]];
    const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
    if (w.holes.some(q => mx > q.x0 && mx < q.x1 && my > q.y0 && my < q.y1)) return;
    pen.quad(wallSpot(w, x0, y0), wallSpot(w, x1, y0), wallSpot(w, x1, y1), wallSpot(w, x0, y1), n, { paint }, [shade(x0, y0), shade(x1, y0), shade(x1, y1), shade(x0, y1)]);
  }));
}

function holes(w: Wall3, body: Pen, glass: Pen): void {
  const deep = w.out ? w.thick : w.thick / 2;
  const n: V3 = [w.n[0], 0, w.n[1]];
  const d: V3 = [w.dir[0], 0, w.dir[1]];
  const neg = (v: V3): V3 => [-v[0], -v[1], -v[2]];
  const own = w.out ? { host: w.n, ctr: wallSpot(w, w.len / 2, 0) } : {};
  const s: Skin = { paint: 'jamb', ...own };
  w.holes.forEach(q => {
    const at = (x: number, y: number, z: number): V3 => wallSpot(w, x, y, -z);
    const far: [number, number, number, number] = [1, 1, 0.86, 0.86];
    body.quad(at(q.x0, q.y0, deep), at(q.x0, q.y0, 0), at(q.x0, q.y1, 0), at(q.x0, q.y1, deep), d, s, [0.86, 1, 1, 0.86]);
    body.quad(at(q.x1, q.y0, 0), at(q.x1, q.y0, deep), at(q.x1, q.y1, deep), at(q.x1, q.y1, 0), neg(d), s, [1, 0.86, 0.86, 1]);
    body.quad(at(q.x0, q.y1, 0), at(q.x1, q.y1, 0), at(q.x1, q.y1, deep), at(q.x0, q.y1, deep), [0, -1, 0], s, far);
    body.quad(at(q.x0, q.y0, deep), at(q.x1, q.y0, deep), at(q.x1, q.y0, 0), at(q.x0, q.y0, 0), [0, 1, 0], { ...own, paint: q.k === 'door' ? 'top' : 'jamb' });
    if (q.k === 'door' && !w.out) return;
    const z = deep * 0.7;
    const paint: Paint = q.k === 'door' ? 'door' : 'glass';
    (q.k === 'door' ? body : glass).quad(at(q.x0, q.y0, z), at(q.x1, q.y0, z), at(q.x1, q.y1, z), at(q.x0, q.y1, z), n, { ...own, paint });
    if (q.k !== 'win') return;
    const bar = 0.05;
    const mid = (q.x0 + q.x1) / 2;
    const frame: [number, number, number, number][] = [[q.x0 + bar / 2, (q.y0 + q.y1) / 2, bar, q.y1 - q.y0], [q.x1 - bar / 2, (q.y0 + q.y1) / 2, bar, q.y1 - q.y0], [mid, q.y0 + bar / 2, q.x1 - q.x0, bar], [mid, q.y1 - bar / 2, q.x1 - q.x0, bar]];
    if (q.x1 - q.x0 > 1) frame.push([mid, (q.y0 + q.y1) / 2, bar, q.y1 - q.y0]);
    frame.forEach(([x, y, fw, fh]) => body.box(at(x, y, z), d, [0, 1, 0], n, fw, fh, 0.03, { ...own, paint: 'plate' }));
  });
}

function tube(pen: Pen, a: V3, b: V3, rad: number, s: Skin): void {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(...d);
  if (len < 1e-4) return;
  const f = d.map(v => v / len) as V3;
  const r: V3 = Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [-f[2], 0, f[0]];
  const u: V3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const neg = (v: V3): V3 => [-v[0], -v[1], -v[2]];
  const from = [0, 1, 2].map(i => a[i] - f[i] * rad) as V3;
  pen.box(from, r, neg(u), f, rad * 2, rad * 2, len + rad * 2, s);
}

function cable(pen: Pen, c: Cable3, flat: Flat3, paint: Paint, line: number): void {
  const host = c.wall >= 0 ? flat.walls[c.wall].n : undefined;
  c.pts.slice(1).forEach((p, i) => tube(pen, c.pts[i], p, CABLE, { paint, line, grow: -1, ...(host ? { ctr: c.pts[0], host } : {}) }));
}

function grooves(pen: Pen, w: Wall3, h: number, lineOf: (id: string) => number): void {
  const n: V3 = [w.n[0], 0, w.n[1]];
  w.cuts.forEach(c => {
    const wide = GROOVE + (c.n - 1) * 0.012;
    const flat = c.y0 === c.y1;
    const top = flat ? Math.min(c.y0, h - 0.08 + wide / 2) : Math.max(c.y0, c.y1);
    const low = flat ? top - wide : Math.min(c.y0, c.y1);
    const x0 = flat ? c.x0 : c.x0 - wide / 2;
    const x1 = flat ? c.x1 : c.x0 + wide / 2;
    const at = (x: number, y: number): V3 => wallSpot(w, x, y, 0.004);
    pen.quad(at(x0, low), at(x1, low), at(x1, top), at(x0, top), n, { paint: 'groove', line: c.lines.length === 1 ? lineOf(c.lines[0]) : -1, ctr: at(x0, low), host: w.n });
  });
}

function thing(pen: Pen, m: Mark3, flat: Flat3, paint: Paint, line: number): void {
  const w = m.wall >= 0 ? flat.walls[m.wall] : null;
  const up: V3 = [0, 1, 0];
  const s: Skin = { paint, line, ctr: m.at, grow: 1, ...(w ? { host: w.n } : {}) };
  const dark: Skin = { ...s, paint: 'detail' };
  const white: Skin = { ...s, paint: 'plate' };
  if (m.k === 'box' || (m.k === 'l' && !w)) {
    const over = m.at[1] > flat.h / 2;
    const n: V3 = over ? [0, -1, 0] : up;
    const [r, u]: [V3, V3] = over ? [[1, 0, 0], [0, 0, 1]] : [[1, 0, 0], [0, 0, -1]];
    const at: V3 = [m.at[0], over ? Math.min(m.at[1], flat.h - 0.002) : m.at[1], m.at[2]];
    const back: V3 = [-n[0], -n[1], -n[2]];
    pen.disc(at, r, [-u[0], -u[1], -u[2]], back, m.k === 'box' ? 0.045 : 0.13, 0.001, s);
    if (m.k === 'box') pen.disc(at, r, u, n, 0.045, 0.035, s);
    else {
      pen.disc(at, r, u, n, 0.13, 0.025, s);
      pen.disc([at[0], at[1] + n[1] * 0.02, at[2]], r, u, n, 0.105, 0.04, { ...s, paint: 'lamp' });
    }
    return;
  }
  const n: V3 = w ? [w.n[0], 0, w.n[1]] : [0, 0, 1];
  const r: V3 = w ? [w.dir[0], 0, w.dir[1]] : [1, 0, 0];
  const at = (x: number, y: number, z: number): V3 => [0, 1, 2].map(i => m.at[i] + r[i] * x + up[i] * y + n[i] * z) as V3;
  if (m.k === 'panel') {
    const own: Skin = { ...s, grow: 0.5 };
    pen.box(at(0, 0, 0), r, up, n, 0.36, 0.44, 0.09, { ...own, paint: 'plate' });
    pen.box(at(0, 0, 0.09), r, up, n, 0.3, 0.38, 0.012, { ...own, paint: 'main' });
    pen.box(at(0.11, 0, 0.1), r, up, n, 0.02, 0.07, 0.012, { ...own, paint: 'plate' });
    return;
  }
  if (m.k === 'l') {
    pen.box(at(0, 0, 0), r, up, n, 0.12, 0.2, 0.03, s);
    pen.box(at(0, 0, 0.03), r, up, n, 0.09, 0.17, 0.06, { ...s, paint: 'lamp' });
    return;
  }
  const gang = m.k === 'o' ? 1 : Math.min(5, m.n);
  const wide = 0.071 * (gang - 1) + 0.082;
  pen.box(at(0, 0, 0), r, up, n, wide + 0.024, 0.106, 0.006, s);
  pen.box(at(0, 0, 0.006), r, up, n, wide, 0.082, 0.007, white);
  for (let k = 0; k < gang; k++) {
    const x = (k - (gang - 1) / 2) * 0.071;
    if (m.k === 's') {
      pen.disc(at(x, 0, 0.013), r, up, n, 0.022, 0.001, { ...s, paint: 'jamb' });
      [-0.0095, 0.0095].forEach(dx => pen.disc(at(x + dx, 0, 0.0135), r, up, n, 0.0038, 0.001, dark));
    } else if (m.k === 'w') {
      pen.box(at(x, 0.008, 0.013), r, up, n, 0.05, 0.034, 0.006, { ...s, paint: 'jamb' });
      pen.box(at(x, -0.017, 0.013), r, up, n, 0.05, 0.016, 0.002, { ...s, paint: 'jamb' });
    } else pen.disc(at(x, 0, 0.013), r, up, n, 0.016, 0.03, dark);
  }
}

export function meshOf(flat: Flat3, paintOf: (line: string) => 'light' | 'socket' | 'power' | 'main', lineOf: (line: string) => number, cuts = true): FlatMesh {
  const [body, walls, tops, glass, things, wires, shades] = Array.from({ length: 7 }, () => new Pen());
  const h = flat.h;
  flat.rooms.forEach(r => {
    const tri = triangles(r.at);
    tri.forEach(([a, b, c]) => {
      const at = (p: V2, y: number): V3 => [p[0], y, p[1]];
      body.tri(at(a, 0), at(c, 0), at(b, 0), [0, 1, 0], { paint: r.wet ? 'tile' : 'wood' });
      body.tri(at(a, h), at(b, h), at(c, h), [0, -1, 0], { paint: 'ceil' });
    });
  });
  flat.walls.forEach(w => {
    wallFace(walls, w, h, 'wall');
    holes(w, body, glass);
    const t = w.thick;
    const cap = w.out ? t : t / 2 + 0.002;
    tops.quad(wallSpot(w, -cap, h, 0), wallSpot(w, w.len + cap, h, 0), wallSpot(w, w.len + cap, h, -cap), wallSpot(w, -cap, h, -cap), [0, 1, 0], { paint: 'top', ...(w.out ? { host: w.n, ctr: wallSpot(w, w.len / 2, 0), grow: 2 } : {}) });
    const strip = Math.min(FADE, w.len / 2);
    [0.005, h - 0.005].forEach((y, k) => {
      const p = [wallSpot(w, 0, y), wallSpot(w, w.len, y), wallSpot(w, w.len, y, strip), wallSpot(w, 0, y, strip)];
      const tone: [number, number, number, number] = [DARK, DARK, 0, 0];
      if (k) shades.quad(p[0], p[1], p[2], p[3], [0, -1, 0], { paint: 'detail' }, tone);
      else shades.quad(p[3], p[2], p[1], p[0], [0, 1, 0], { paint: 'detail' }, [0, 0, DARK, DARK]);
    });
    if (cuts) grooves(wires, w, h, lineOf);
  });
  flat.cables.forEach(c => cable(wires, c, flat, paintOf(c.line), lineOf(c.line)));
  flat.marks.forEach(m => thing(things, m, flat, m.k === 'panel' ? 'main' : paintOf(m.line), m.k === 'panel' && !m.line ? -1 : lineOf(m.line)));
  flat.risers.forEach(([x, z]) => tube(things, [x, 0, z], [x, h, z], 0.05, { paint: 'main' }));
  return { body: body.done(), walls: walls.done(), tops: tops.done(), glass: glass.done(), things: things.done(), wires: wires.done(), shades: shades.done() };
}
