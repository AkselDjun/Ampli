import type { Cable3, Face3, Flat3, Gap3, Item3, Mark3, V2, V3, Wall3 } from './flat3d';
import type { Frame, Piece, Skin } from './flatpen';
import type { Ring } from './flatwalls';
import { Kit, frameAt, spot } from './flatpen';
import { CUT_H, awayFrom, wallSpot } from './flat3d';
import { furnish3 } from './furnimesh';
import { insideRoom } from './roomplan';

export type FlatMesh = Piece[];
export type Trade = 'light' | 'socket' | 'power' | 'main';

export const CABLE = 0.0065;
const DARK = 0.34;
const FADE = 0.5;
const CELL = 0.35;
const GROOVE = 0.036;
const SKIRT_H = 0.08;
const SKIRT_D = 0.015;
const CASE_W = 0.07;
const CASE_D = 0.012;
const LEAF = 0.04;
const PAIR = 1.2;
const SHUT = 0.07;
const UP: V3 = [0, 1, 0];
const DOWN: V3 = [0, -1, 0];

const cross = (o: V2, a: V2, b: V2): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const turned = (at: V2[]): number => at.reduce((s, p, i) => s + p[0] * at[(i + 1) % at.length][1] - at[(i + 1) % at.length][0] * p[1], 0);
const same = (a: V2, b: V2): boolean => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;

export function triangles(at: V2[]): [V2, V2, V2][] {
  const left = turned(at) > 0 ? [...at] : [...at].reverse();
  const out: [V2, V2, V2][] = [];
  while (left.length > 3) {
    const n = left.length;
    const ear = left.findIndex((p, i) => {
      const a = left[(i + n - 1) % n];
      const b = left[(i + 1) % n];
      return cross(a, p, b) > 1e-9 && !left.some(q => !same(q, a) && !same(q, p) && !same(q, b) && cross(a, p, q) >= 0 && cross(p, b, q) >= 0 && cross(b, a, q) >= 0);
    });
    const i = ear < 0 ? 0 : ear;
    if (ear >= 0) out.push([left[(i + n - 1) % n], left[i], left[(i + 1) % n]]);
    left.splice(i, 1);
  }
  if (left.length === 3 && Math.abs(cross(left[0], left[1], left[2])) > 1e-9) out.push([left[0], left[1], left[2]]);
  return out;
}

const meets = (a: V2, b: V2, c: V2, d: V2): boolean => !same(a, c) && !same(a, d) && !same(b, c) && !same(b, d)
  && cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0;

export function ringTris({ at, holes }: Ring): [V2, V2, V2][] {
  let whole = [...at];
  const rest = [...holes];
  while (rest.length) {
    const lines = [whole, ...rest].flatMap(r => r.map((p, i): [V2, V2] => [p, r[(i + 1) % r.length]]));
    const links = rest.flatMap((h, k) => h.flatMap((p, i) => whole.map((q, j) => ({ k, i, j, d: Math.hypot(p[0] - q[0], p[1] - q[1]) }))));
    const best = links.sort((a, b) => a.d - b.d).find(({ k, i, j }) => !lines.some(([c, d]) => meets(rest[k][i], whole[j], c, d)));
    if (!best) break;
    const [h] = rest.splice(best.k, 1);
    whole = [...whole.slice(0, best.j + 1), ...h.slice(best.i), ...h.slice(0, best.i + 1), ...whole.slice(best.j)];
  }
  return triangles(whole);
}

export function finer(tris: [V2, V2, V2][], cell = CELL): [V2, V2, V2][] {
  const mid = (a: V2, b: V2): V2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const long = (a: V2, b: V2): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) > cell;
  const cut = ([a, b, c]: [V2, V2, V2]): [V2, V2, V2][] => {
    const [ab, bc, ca] = [long(a, b), long(b, c), long(c, a)];
    if (!ab && !bc && !ca) return [[a, b, c]];
    if (ab && bc && ca) {
      const [p, q, r] = [mid(a, b), mid(b, c), mid(c, a)];
      return ([[a, p, r], [p, b, q], [r, q, c], [p, q, r]] as [V2, V2, V2][]).flatMap(cut);
    }
    if (!ab) return cut([b, c, a]);
    const p = mid(a, b);
    if (bc) {
      const q = mid(b, c);
      return ([[a, p, q], [p, b, q], [a, q, c]] as [V2, V2, V2][]).flatMap(cut);
    }
    if (ca) {
      const r = mid(c, a);
      return ([[a, p, r], [p, b, c], [p, c, r]] as [V2, V2, V2][]).flatMap(cut);
    }
    return ([[a, p, c], [p, b, c]] as [V2, V2, V2][]).flatMap(cut);
  };
  return tris.flatMap(cut);
}

const ramp = (d: number): number => 1 - DARK * Math.max(0, 1 - d / FADE) ** 2;
const uniq = (v: number[], lo: number, hi: number): number[] => v.filter(x => x >= lo - 1e-6 && x <= hi + 1e-6).sort((a, b) => a - b).filter((x, i, all) => !i || x - all[i - 1] > 0.001);
const steps = (lo: number, hi: number, cell: number): number[] => {
  const n = Math.max(1, Math.ceil((hi - lo) / cell));
  return Array.from({ length: n + 1 }, (_x, i) => lo + ((hi - lo) * i) / n);
};

const LAP = 0.002;

type Slot = Pick<Face3['holes'][number], 'x0' | 'x1' | 'y0' | 'y1'>;

function sheet(kit: Kit, paint: Piece['paint'], q: Frame, len: number, y0: number, y1: number, holes: Slot[], soft: boolean): void {
  const pen = kit.pen('wall', paint);
  const near = soft ? [y0 + FADE / 2, y0 + FADE, y1 - FADE, y1 - FADE / 2] : [];
  const xs = uniq([...steps(0, len, soft ? CELL : 1.5), ...(soft ? [FADE / 2, len - FADE / 2] : []), ...holes.flatMap(h => [h.x0, h.x1])], 0, len);
  const ys = uniq([...steps(y0, y1, soft ? 0.5 : 1.5), ...near, ...holes.flatMap(h => [h.y0, h.y1])], y0, y1);
  const shade = (x: number, y: number): number => (soft ? ramp(Math.min(x, len - x)) * ramp(y - y0) * ramp((y1 - y) * 1.4) : 1);
  xs[0] -= LAP;
  xs[xs.length - 1] += LAP;
  xs.slice(1).forEach((x1, i) => ys.slice(1).forEach((t, k) => {
    const [x0, b] = [xs[i], ys[k]];
    const [mx, my] = [(x0 + x1) / 2, (b + t) / 2];
    if (holes.some(h => mx > h.x0 && mx < h.x1 && my > h.y0 && my < h.y1)) return;
    pen.quad(spot(q, x0, b, 0), spot(q, x1, b, 0), spot(q, x1, t, 0), spot(q, x0, t, 0), q.f, [shade(x0, b), shade(x1, b), shade(x1, t), shade(x0, t)]);
  }));
}

const hostOf = (w: Wall3): Skin => (w.out ? { host: w.n, ctr: wallSpot(w, w.len / 2, 0) } : {});

function skirts(kit: Kit, w: Wall3, flat: Flat3): void {
  const r = flat.rooms[w.room];
  if (r.wet || w.high < flat.top || w.thick < 0.02) return;
  const q = frameAt([w.a[0], 0, w.a[1]], w.n);
  const at = r.at.flat();
  const turns = (x: number, way: number): number => {
    const p = spot(q, x + way * 0.02, 0, 0.01);
    return insideRoom(at, p[0], p[2]) ? SKIRT_D : 0;
  };
  const doors = w.holes.filter(h => h.y0 < SKIRT_H).map(h => [h.x0 - CASE_W + 0.01, h.x1 + CASE_W - 0.01]);
  const ends = [-turns(0, -1), ...doors.flat(), w.len + turns(w.len, 1)];
  for (let i = 0; i < ends.length; i += 2) {
    const [x0, x1] = [ends[i], ends[i + 1]];
    if (x1 - x0 > 0.01) kit.pen('item', 'plate').box(q, (x0 + x1) / 2, 0, SKIRT_D / 2, x1 - x0, SKIRT_H, SKIRT_D);
  }
}

function lining(kit: Kit, q: Frame, g: Gap3, floor: Piece['paint']): void {
  const [w, z] = [g.w / 2, g.deep];
  const jamb = kit.pen('item', 'jamb');
  const at = (x: number, y: number, d: number): V3 => spot(q, x, y, d);
  const left = q.r;
  const right: V3 = [-q.r[0], 0, -q.r[2]];
  jamb.quad(at(-w, g.y0, 0), at(-w, g.y0, z), at(-w, g.y1, z), at(-w, g.y1, 0), left, [1, 0.9, 0.9, 1]);
  jamb.quad(at(w, g.y0, 0), at(w, g.y0, z), at(w, g.y1, z), at(w, g.y1, 0), right, [1, 0.9, 0.9, 1]);
  jamb.quad(at(-w, g.y1, 0), at(w, g.y1, 0), at(w, g.y1, z), at(-w, g.y1, z), DOWN, [0.9, 0.9, 0.84, 0.84]);
  const low = g.k === 'door' ? kit.pen('floor', floor) : jamb;
  low.quad(at(-w, g.y0, 0), at(w, g.y0, 0), at(w, g.y0, z), at(-w, g.y0, z), UP);
}

function sash(kit: Kit, q: Frame, x: number, y: number, z: number, w: number, h: number, bar: number, d: number): void {
  const pen = kit.pen('item', 'plate');
  pen.box(q, x - (w - bar) / 2, y, z, bar, h, d);
  pen.box(q, x + (w - bar) / 2, y, z, bar, h, d);
  pen.box(q, x, y, z, w - bar * 2, bar, d);
  pen.box(q, x, y + h - bar, z, w - bar * 2, bar, d);
  const g = kit.pen('glass', 'glass');
  const [gx, y0, y1] = [(w - bar * 2) / 2, y + bar, y + h - bar];
  g.quad(spot(q, x - gx, y0, z), spot(q, x + gx, y0, z), spot(q, x + gx, y1, z), spot(q, x - gx, y1, z), q.f);
}

function pane(kit: Kit, q: Frame, g: Gap3): void {
  const z = Math.max(0.035, Math.min(g.deep - 0.05, g.deep * 0.62));
  const h = g.y1 - g.y0;
  const pen = kit.pen('item', 'plate');
  const b = 0.045;
  pen.box(q, -(g.w - b) / 2, g.y0, z, b, h, 0.07);
  pen.box(q, (g.w - b) / 2, g.y0, z, b, h, 0.07);
  pen.box(q, 0, g.y0, z, g.w - b * 2, b, 0.07);
  pen.box(q, 0, g.y1 - b, z, g.w - b * 2, b, 0.07);
  const n = g.w > 2.4 ? 4 : g.w > 1.7 ? 3 : g.w > 0.95 ? 2 : 1;
  const wide = (g.w - b * 2) / n;
  for (let i = 0; i < n; i++) {
    const x = -(g.w - b * 2) / 2 + wide * (i + 0.5);
    sash(kit, q, x, g.y0 + b, z - 0.012, wide, h - b * 2, 0.055, 0.06);
    if (i % 2 === 0 || n === 1) {
      const hx = x + (wide / 2 - 0.028) * (i === n - 1 && n > 1 ? -1 : 1);
      kit.pen('item', 'steel').box(q, hx, g.y0 + h * 0.42, z - 0.052, 0.022, 0.12, 0.02);
    }
  }
  if (g.y0 > 0.2 && z > 0.05) kit.pen('item', 'plate').box(q, 0, g.y0 - 0.005, (z - 0.03 - 0.045) / 2, g.w + 0.08, 0.03, z - 0.03 + 0.045);
  if (g.out && g.deep - z > 0.05) kit.pen('item', 'steel').box(q, 0, g.y0, (z + 0.035 + g.deep + 0.03) / 2, g.w, 0.012, g.deep - z - 0.005);
}

function handle(kit: Kit, q: Frame, x: number, z: number, way: number, to: number): void {
  const pen = kit.pen('item', 'steel');
  pen.box(q, x, 0.97, z + way * 0.004, 0.05, 0.05, 0.008);
  pen.box(q, x, 0.985, z + way * 0.025, 0.018, 0.018, 0.045);
  pen.box(q, x + to * 0.055, 0.985, z + way * 0.048, 0.13, 0.018, 0.016);
}

function doorway(kit: Kit, q: Frame, g: Gap3, flat: Flat3): void {
  const h = g.y1 - g.y0;
  const glazed = g.rooms.some(i => i >= 0 && flat.rooms[i].rail > 0) || (g.out && flat.rooms[g.rooms[0]].rail > 0);
  const entry = g.out && !glazed;
  const trim = kit.pen('item', entry ? 'entry' : glazed ? 'plate' : 'door');
  const b = 0.03;
  trim.box(q, -(g.w - b) / 2, g.y0, g.deep / 2, b, h, g.deep + 0.004);
  trim.box(q, (g.w - b) / 2, g.y0, g.deep / 2, b, h, g.deep + 0.004);
  trim.box(q, 0, g.y1 - b, g.deep / 2, g.w - b * 2, b, g.deep + 0.004);
  [-CASE_D / 2, g.deep + CASE_D / 2].forEach((z, k) => {
    if (k && g.out) return;
    trim.box(q, -(g.w + CASE_W) / 2 + 0.01, g.y0, z, CASE_W, h + CASE_W - 0.01, CASE_D);
    trim.box(q, (g.w + CASE_W) / 2 - 0.01, g.y0, z, CASE_W, h + CASE_W - 0.01, CASE_D);
    trim.box(q, 0, g.y1 - 0.01, z, g.w - 0.02, CASE_W, CASE_D);
  });
  const w = g.w - b * 2 - 0.006;
  const tall = h - b - 0.012;
  if (!g.o && !entry) return;
  if (entry || !g.o) {
    kit.pen('item', 'entry').box(q, 0, g.y0 + 0.006, 0.05, w, tall, SHUT);
    handle(kit, q, w / 2 - 0.07, 0.015, -1, -1);
    return;
  }
  if (g.w > PAIR) [-1, 1].forEach(side => leafOn(kit, q, g, side, w / 2 - 0.002, tall, glazed));
  else leafOn(kit, q, g, g.hinge ? 1 : -1, w, tall, glazed);
}

function leafOn(kit: Kit, q: Frame, g: Gap3, side: number, w: number, tall: number, glazed: boolean): void {
  const face = g.far ? g.deep : 0;
  const out: V2 = g.far ? g.n : [-g.n[0], -g.n[1]];
  const o = spot(q, side * (g.w / 2 - 0.03 - LEAF / 2), g.y0 + 0.006, face);
  const leafN: V2 = [q.r[0], q.r[2]];
  const leaf = frameAt(o, leafN);
  const along = leaf.r[0] * out[0] + leaf.r[2] * out[1] > 0 ? 1 : -1;
  if (glazed) sash(kit, leaf, (along * w) / 2, 0, 0, w, tall, 0.09, 0.06);
  else {
    kit.pen('item', 'door').box(leaf, (along * w) / 2, 0, 0, w, tall, LEAF);
    const deco = kit.pen('item', 'door');
    [[0.12, tall * 0.42], [tall * 0.42 + 0.24, tall - 0.12]].forEach(([lo, hi]) => [-1, 1].forEach(way => {
      const [z, t, m] = [way * (LEAF / 2 + 0.003), 0.012, 0.11];
      const wide = w - m * 2;
      deco.box(leaf, (along * w) / 2, lo, z, wide, t, 0.006);
      deco.box(leaf, (along * w) / 2, hi - t, z, wide, t, 0.006);
      deco.box(leaf, (along * w) / 2 - wide / 2 + t / 2, lo + t, z, t, hi - lo - t * 2, 0.006);
      deco.box(leaf, (along * w) / 2 + wide / 2 - t / 2, lo + t, z, t, hi - lo - t * 2, 0.006);
    }));
  }
  const cut = kit.pen('cut', glazed ? 'water' : 'door');
  const at = (x: number, z: number): V3 => spot({ ...leaf, o: [leaf.o[0], 0, leaf.o[2]] }, along * x, 0, z * LEAF);
  if (g.y0 < CUT_H && g.y1 > CUT_H) cut.quad(at(0, -0.6), at(w, -0.6), at(w, 0.6), at(0, 0.6), UP);
  [-1, 1].forEach(way => handle(kit, leaf, along * (w - 0.06), (way * LEAF) / 2, way, -along));
}

function structure(kit: Kit, flat: Flat3): void {
  const { shell, open, owners, walls, top } = flat;
  const skinOf = (owner: number, out: boolean): Skin => (owner >= 0 && out && walls[owners[owner]] ? { ...hostOf({ ...walls[owners[owner]], out: true }), grow: 2 } : {});
  const highOf = (owner: number, low: boolean): number => (low && owner >= 0 ? walls[owners[owner]].high : top);
  shell.blocks.forEach(b => {
    kit.skin = skinOf(b.owner, b.out);
    const y = highOf(b.owner, b.low);
    b.rings.flatMap(ringTris).forEach(t => {
      const [p, q, r] = t.map(([x, z]): V3 => [x, y, z]);
      kit.pen('cap', b.low ? 'steel' : 'top').tri(p, q, r, UP);
    });
  });
  kit.skin = {};
  open.blocks.filter(b => !b.low).forEach(b => b.rings.flatMap(ringTris).forEach(t => {
    const [p, q, r] = t.map(([x, z]): V3 => [x, 0, z]);
    kit.pen('cut', 'top').tri(p, q, r, UP);
  }));
  const outs = new Set(shell.blocks.filter(b => b.out).map(b => b.owner));
  shell.joins.forEach(j => {
    kit.skin = outs.has(j.owner) ? hostOf({ ...walls[owners[j.owner]], out: true }) : {};
    const y = highOf(j.owner, j.low);
    const at = (p: V2, h: number): V3 => [p[0], h, p[1]];
    kit.pen('join', 'top').quad(at(j.a, 0), at(j.b, 0), at(j.b, y), at(j.a, y), [j.n[0], 0, j.n[1]]);
  });
  flat.skins.forEach(s => {
    kit.skin = hostOf({ ...walls[s.wall], out: true });
    sheet(kit, 'facade', frameAt([s.a[0], 0, s.a[1]], s.n), s.len, s.y0, s.y1, s.holes, false);
  });
  kit.skin = {};
}

function tube(kit: Kit, layer: 'mark' | 'wire', paint: Piece['paint'], a: V3, b: V3, rad: number): void {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(...d);
  if (len < 1e-4) return;
  const f = d.map(v => v / len) as V3;
  const r: V3 = Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [-f[2], 0, f[0]];
  const u: V3 = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  kit.pen(layer, paint).box({ o: a, r, u, f }, 0, -rad, len / 2, rad * 2, rad * 2, len + rad * 2);
}

function cable(kit: Kit, c: Cable3, flat: Flat3, paint: Trade, line: number): void {
  const host = c.wall >= 0 ? flat.walls[c.wall].n : undefined;
  kit.skin = { line, grow: -1, ...(host ? { ctr: c.pts[0], host } : {}) };
  c.pts.slice(1).forEach((p, i) => tube(kit, 'wire', paint, c.pts[i], p, CABLE));
}

function grooves(kit: Kit, w: Wall3, h: number, lineOf: (id: string) => number): void {
  const n: V3 = [w.n[0], 0, w.n[1]];
  w.cuts.forEach(c => {
    const wide = GROOVE + (c.n - 1) * 0.012;
    const flat = c.y0 === c.y1;
    const top = flat ? Math.min(c.y0, h - 0.08 + wide / 2) : Math.max(c.y0, c.y1);
    const low = flat ? top - wide : Math.min(c.y0, c.y1);
    const x0 = flat ? c.x0 : c.x0 - wide / 2;
    const x1 = flat ? c.x1 : c.x0 + wide / 2;
    const at = (x: number, y: number): V3 => wallSpot(w, x, y, 0.004);
    kit.skin = { line: c.lines.length === 1 ? lineOf(c.lines[0]) : -1, ctr: at(x0, low), host: w.n };
    kit.pen('wire', 'groove').quad(at(x0, low), at(x1, low), at(x1, top), at(x0, top), n);
  });
}

function thing(kit: Kit, m: Mark3, flat: Flat3, paint: Trade, line: number): void {
  const w = m.wall >= 0 ? flat.walls[m.wall] : null;
  kit.skin = { line, ctr: m.at, grow: m.k === 'panel' ? 0.5 : 1, room: m.room, ...(w ? { host: w.n } : {}) };
  const pen = (p: Piece['paint']) => kit.pen('mark', p);
  if (m.k === 'box' || (m.k === 'l' && !w)) {
    const over = m.at[1] > flat.h / 2;
    const u = over ? DOWN : UP;
    const q: Frame = { o: [m.at[0], over ? Math.min(m.at[1], flat.h - 0.002) : m.at[1], m.at[2]], r: [1, 0, 0], u, f: [0, 0, 1] };
    if (m.k === 'box') pen(paint).turn(q, 0, 0, [[0, 0], [0.045, 0], [0.045, 0.035], [0, 0.035]]);
    else {
      pen('plate').turn(q, 0, 0, [[0.16, 0], [0.16, 0.03], [0.15, 0.035]], 1, 24);
      pen('lamp').turn(q, 0, 0, [[0.15, 0.03], [0.145, 0.055], [0.11, 0.075], [0, 0.085]], 1, 24);
    }
    return;
  }
  const q = frameAt(m.at, w ? w.n : [0, 1]);
  if (m.k === 'panel') {
    pen('plate').box(q, 0, -0.22, 0.045, 0.36, 0.44, 0.09);
    pen('main').box(q, 0, -0.19, 0.096, 0.3, 0.38, 0.012);
    pen('plate').box(q, 0.11, -0.035, 0.106, 0.02, 0.07, 0.012);
    return;
  }
  if (m.k === 'l') {
    pen('steel').box(q, 0, -0.1, 0.015, 0.12, 0.2, 0.03);
    pen('lamp').soft(q, 0, -0.085, 0.06, 0.09, 0.17, 0.06, 0.02);
    return;
  }
  const gang = m.k === 'o' ? 1 : Math.min(5, m.n);
  const wide = 0.071 * (gang - 1) + 0.082;
  pen(paint).box(q, 0, -0.053, 0.002, wide + 0.024, 0.106, 0.004);
  pen('plate').box(q, 0, -0.041, 0.0075, wide, 0.082, 0.009);
  for (let k = 0; k < gang; k++) {
    const x = (k - (gang - 1) / 2) * 0.071;
    const own: Frame = { o: spot(q, x, 0, 0), r: q.r, u: q.f, f: [0, -1, 0] };
    if (m.k === 's') {
      pen('jamb').turn(own, 0, 0, [[0.023, 0.0122], [0.021, 0.0128], [0, 0.0128]]);
      [-0.0095, 0.0095].forEach(dx => pen('detail').turn(own, dx, 0, [[0.0032, 0.013], [0, 0.0133]], 1, 8));
    } else if (m.k === 'w') pen('jamb').box(q, x, -0.027, 0.0135, 0.052, 0.054, 0.005);
    else pen('detail').turn(own, 0, 0, [[0.016, 0.012], [0.016, 0.042], [0, 0.042]]);
  }
}

function wallPart(kit: Kit, w: Wall3, flat: Flat3): void {
  const r = flat.rooms[w.room];
  kit.skin = { ...hostOf(w), room: w.room };
  const low = w.high < flat.top;
  if (w.thick >= 0.02) sheet(kit, low ? 'facade' : r.paint, frameAt([w.a[0], 0, w.a[1]], w.n), w.len, 0, low ? w.high : r.h, w.holes, !low);
  if (r.h < flat.top - 0.001 && !low && w.thick >= 0.02) sheet(kit, 'white', frameAt([w.a[0], 0, w.a[1]], w.n), w.len, r.h, flat.top, [], false);
  skirts(kit, w, flat);
}

function traceOf(kit: Kit, q: Frame, g: Gap3, glazed: boolean): void {
  const entry = g.k === 'door' && g.out && !glazed;
  const paint = g.k === 'win' || glazed ? 'water' : entry ? 'entry' : 'door';
  const strip = (pen: ReturnType<Kit['pen']>, y: number, z0: number, z1: number): void =>
    pen.quad(spot(q, -g.w / 2, y, z0), spot(q, g.w / 2, y, z0), spot(q, g.w / 2, y, z1), spot(q, -g.w / 2, y, z1), UP);
  if (g.out) strip(kit.pen('item', paint), g.y1 + 0.02, 0, g.deep);
  if (g.y0 < CUT_H && g.y1 > CUT_H && (g.k === 'win' || entry)) strip(kit.pen('cut', paint), 0, entry ? 0.05 - SHUT / 2 : 0, entry ? 0.05 + SHUT / 2 : g.deep);
}

export function meshOf(flat: Flat3, paintOf: (line: string) => Trade, lineOf: (line: string) => number, cuts = true): FlatMesh {
  const kit = new Kit();
  flat.rooms.forEach((r, room) => {
    kit.skin = { room };
    finer(triangles(r.at)).forEach(t => {
      const [a, b, c] = t.map(([x, z]): V3 => [x, 0, z]);
      const [ao, bo, co] = t.map(([x, z]) => ramp(awayFrom(r.at, x, z)));
      kit.pen('floor', r.floor).tri(a, b, c, UP, [ao, bo, co]);
      if (!r.rail) kit.pen('ceil', 'ceil').tri([a[0], r.h, a[2]], [b[0], r.h, b[2]], [c[0], r.h, c[2]], DOWN, [ao, bo, co]);
    });
  });
  structure(kit, flat);
  flat.walls.forEach(w => wallPart(kit, w, flat));
  flat.gaps.forEach(g => {
    const w = flat.walls[g.wall];
    kit.skin = { ...hostOf(w), room: g.rooms[0], ...(w.out ? { grow: 3 } : {}) };
    const q = frameAt([g.at[0], 0, g.at[1]], g.n);
    lining(kit, q, g, flat.rooms[g.rooms[0]].floor);
    traceOf(kit, q, g, g.k === 'door' && g.rooms.some(i => i >= 0 && flat.rooms[i].rail > 0));
    if (g.k === 'win') pane(kit, q, g);
    else doorway(kit, q, g, flat);
  });
  if (cuts) flat.walls.forEach(w => grooves(kit, w, flat.h, lineOf));
  flat.cables.forEach(c => cable(kit, c, flat, paintOf(c.line), lineOf(c.line)));
  flat.marks.forEach(m => thing(kit, m, flat, m.k === 'panel' ? 'main' : paintOf(m.line), m.k === 'panel' && !m.line ? -1 : lineOf(m.line)));
  kit.skin = {};
  flat.risers.forEach(([x, z]) => tube(kit, 'mark', 'main', [x, 0, z], [x, flat.h, z], 0.05));
  return kit.done();
}

export function dressOf(items: Item3[]): FlatMesh {
  const kit = new Kit();
  items.forEach(q => {
    kit.skin = { room: q.room };
    furnish3(kit, q);
  });
  return kit.done();
}

export const alone = (q: Item3): FlatMesh => dressOf([{ ...q, room: -1, at: [0, 0], a: 0 }]);
