import type { Flat3, Item3, Mark3, V2, V3, Wall3 } from './flat3d';
import { awayFrom, wallSpot } from './flat3d';
import { insideRoom } from './roomplan';
import { WARES } from './furnish';

export interface Cam {
  eye: V3;
  yaw: number;
  pitch: number;
  fov: number;
}

export interface Orbit {
  to: V3;
  yaw: number;
  pitch: number;
  dist: number;
}

export interface Axes {
  r: V3;
  u: V3;
  f: V3;
}

export interface Hit {
  t: number;
  wall: number;
  x: number;
  y: number;
}

export const EYE = 1.6;
export const FOV_OVER = 0.7;
export const FOV_WALK = 1.15;
export const FOV_TOP = 0.16;
export const TOP_PITCH = -Math.PI / 2;
export const PITCH_MAX = 1.3;
const BODY = 0.28;
const DOOR_BODY = 0.12;
const STEP = 0.05;
const PICK_PX = 24;
const TOP: readonly [number, number] = [-1.5, -0.35];

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export function axesOf(yaw: number, pitch: number): Axes {
  const [sy, cy, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)];
  return { r: [cy, 0, sy], u: [-sy * sp, cp, cy * sp], f: [sy * cp, sp, -cy * cp] };
}

export function orbitCam(o: Orbit, fov = FOV_OVER): Cam {
  const { f } = axesOf(o.yaw, o.pitch);
  return { eye: [o.to[0] - f[0] * o.dist, o.to[1] - f[1] * o.dist, o.to[2] - f[2] * o.dist], yaw: o.yaw, pitch: o.pitch, fov };
}

export const tanOf = (fov: number, aspect: number): V2 => {
  const t = Math.tan(fov / 2);
  return aspect >= 1 ? [t * aspect, t] : [t, t / aspect];
};

export const lowered = (pitch: number, fov: number, aspect: number, drop: number): number => clamp(pitch + Math.atan(drop * tanOf(fov, aspect)[1]), -PITCH_MAX, PITCH_MAX);

export function project(c: Cam, aspect: number, p: V3): V3 {
  const a = axesOf(c.yaw, c.pitch);
  const d = minus(p, c.eye);
  const z = dot(d, a.f);
  const [tx, ty] = tanOf(c.fov, aspect);
  const k = Math.max(1e-6, Math.abs(z));
  return [dot(d, a.r) / k / tx, dot(d, a.u) / k / ty, z];
}

export function rayOf(c: Cam, aspect: number, nx: number, ny: number): V3 {
  const a = axesOf(c.yaw, c.pitch);
  const [tx, ty] = tanOf(c.fov, aspect);
  const d = [0, 1, 2].map(i => a.f[i] + a.r[i] * nx * tx + a.u[i] * ny * ty) as V3;
  const len = Math.hypot(...d);
  return [d[0] / len, d[1] / len, d[2] / len];
}

export function fitOrbit(flat: Flat3, aspect: number, yaw = 0.5, pitch = -0.95, fov = FOV_OVER): Orbit {
  const pts = flat.walls.flatMap(w => [0, w.len].flatMap(t => [0, w.high].map((y): V3 => [w.a[0] + w.dir[0] * t - w.n[0] * 0.2, y, w.a[1] + w.dir[1] * t - w.n[1] * 0.2])));
  const { r, u } = axesOf(yaw, pitch);
  const [tx, ty] = tanOf(fov, aspect);
  let o: Orbit = { to: [0, flat.h / 3, 0], yaw, pitch, dist: Math.hypot(...flat.size) * 2 + 2 };
  if (!pts.length) return o;
  for (let k = 0; k < 12; k++) {
    const seen = pts.map(p => project(orbitCam(o, fov), aspect, p));
    const [x0, x1, y0, y1] = [Math.min(...seen.map(p => p[0])), Math.max(...seen.map(p => p[0])), Math.min(...seen.map(p => p[1])), Math.max(...seen.map(p => p[1]))];
    const [dx, dy] = [((x0 + x1) / 2) * tx * o.dist, ((y0 + y1) / 2) * ty * o.dist];
    const grow = Math.max((x1 - x0) / 2 / 0.92, (y1 - y0) / 2 / 0.84);
    o = { ...o, to: [o.to[0] + r[0] * dx + u[0] * dy, o.to[1] + r[1] * dx + u[1] * dy, o.to[2] + r[2] * dx + u[2] * dy], dist: Math.max(2, o.dist * grow) };
  }
  return o;
}

export const turnOrbit = (o: Orbit, dYaw: number, dPitch: number): Orbit => ({ ...o, yaw: o.yaw + dYaw, pitch: clamp(o.pitch + dPitch, ...TOP) });
export const zoomOrbit = (o: Orbit, k: number, far: number, near = 2.5): Orbit => ({ ...o, dist: clamp(o.dist * k, near, far * 1.6) });

export function panOrbit(o: Orbit, dx: number, dy: number, flat: Flat3): Orbit {
  const { r, f } = axesOf(o.yaw, 0);
  const [w, d] = [flat.size[0] / 2, flat.size[1] / 2];
  return { ...o, to: [clamp(o.to[0] + r[0] * dx + f[0] * dy, -w, w), o.to[1], clamp(o.to[2] + r[2] * dx + f[2] * dy, -d, d)] };
}

export const facesEye = (w: Pick<Wall3, 'a' | 'n'>, eye: V3): boolean => (eye[0] - w.a[0]) * w.n[0] + (eye[2] - w.a[1]) * w.n[1] > 0;

export function hitWall(flat: Flat3, eye: V3, d: V3, max = Infinity): Hit | null {
  let best: Hit | null = null;
  flat.walls.forEach((w, wall) => {
    const down = d[0] * w.n[0] + d[2] * w.n[1];
    if (down >= -1e-9) return;
    const t = ((w.a[0] - eye[0]) * w.n[0] + (w.a[1] - eye[2]) * w.n[1]) / down;
    if (t <= 1e-6 || t >= (best?.t ?? max)) return;
    const y = eye[1] + d[1] * t;
    const x = (eye[0] + d[0] * t - w.a[0]) * w.dir[0] + (eye[2] + d[2] * t - w.a[1]) * w.dir[1];
    if (x < 0 || x > w.len || y < 0 || y > flat.h) return;
    if (w.holes.some(q => x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1)) return;
    best = { t, wall, x, y };
  });
  return best;
}

export const roomIn = (flat: Flat3, x: number, z: number): number => flat.rooms.findIndex(r => insideRoom(r.at.flat(), x, z));

export function hitFloor(eye: V3, d: V3): { t: number; at: V2 } | null {
  if (d[1] >= -1e-6) return null;
  const t = -eye[1] / d[1];
  return { t, at: [eye[0] + d[0] * t, eye[2] + d[2] * t] };
}

export function seen(flat: Flat3, eye: V3, m: Pick<Mark3, 'at' | 'wall'>, through: boolean): boolean {
  if (through) return true;
  if (m.wall >= 0 && !facesEye(flat.walls[m.wall], eye)) return false;
  const d = minus(m.at, eye);
  const len = Math.hypot(...d) || 1;
  return !hitWall(flat, eye, [d[0] / len, d[1] / len, d[2] / len], len - 0.06);
}

export function pickMark(flat: Flat3, c: Cam, w: number, h: number, x: number, y: number, through: boolean, on: (m: Mark3) => boolean = () => true): Mark3 | null {
  const near = flat.marks.flatMap(m => {
    if (!on(m)) return [];
    const [nx, ny, z] = project(c, w / h, m.at);
    const off = Math.hypot(((nx + 1) / 2) * w - x, ((1 - ny) / 2) * h - y);
    return z > 0.05 && off <= PICK_PX ? [{ m, off }] : [];
  }).sort((a, b) => a.off - b.off);
  return near.find(q => seen(flat, c.eye, q.m, through))?.m ?? null;
}

export function pickRoom(flat: Flat3, c: Cam, aspect: number, nx: number, ny: number): number {
  const d = rayOf(c, aspect, nx, ny);
  const wall = hitWall(flat, c.eye, d);
  const floor = hitFloor(c.eye, d);
  if (wall && (!floor || wall.t < floor.t)) return flat.walls[wall.wall].room;
  return floor ? roomIn(flat, ...floor.at) : -1;
}

const SILL = 0.02;
const inPass = (flat: Flat3, x: number, z: number): boolean => flat.passes.some(p => {
  const [dx, dz] = [x - p.at[0], z - p.at[1]];
  const across = Math.abs(dz * p.dir[0] - dx * p.dir[1]);
  if (Math.abs(dx * p.dir[0] + dz * p.dir[1]) > Math.max(0.05, p.half - DOOR_BODY)) return false;
  const room = roomIn(flat, x, z);
  return room < 0 ? across <= p.thick + SILL : p.rooms.includes(room) && across <= p.deep;
});

const ITEM_BODY = 0.16;
const barred = (flat: Flat3, x: number, z: number): boolean => flat.items.some(i => {
  if (WARES[i.k].under || i.k === 'rad') return false;
  const [dx, dz] = [x - i.at[0], z - i.at[1]];
  const [c, s] = [Math.cos(i.a), Math.sin(i.a)];
  return Math.hypot(Math.max(0, Math.abs(dx * c + dz * s) - i.w / 2), Math.max(0, Math.abs(-dx * s + dz * c) - i.d / 2)) < ITEM_BODY;
});

export function canStand(flat: Flat3, x: number, z: number, body = BODY): boolean {
  if (barred(flat, x, z)) return false;
  const i = roomIn(flat, x, z);
  return (i >= 0 && awayFrom(flat.rooms[i].at, x, z) >= Math.min(body, awayFrom(flat.rooms[i].at, ...flat.rooms[i].mid) * 0.8)) || inPass(flat, x, z);
}

export function walkTo(flat: Flat3, from: V2, to: V2): V2 {
  const n = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / STEP));
  const [sx, sz] = [(to[0] - from[0]) / n, (to[1] - from[1]) / n];
  let at = from;
  for (let k = 0; k < n; k++) {
    const next = ([[at[0] + sx, at[1] + sz], [at[0] + sx, at[1]], [at[0], at[1] + sz]] as V2[]).find(p => (p[0] !== at[0] || p[1] !== at[1]) && canStand(flat, ...p));
    if (!next) break;
    at = next;
  }
  return at;
}

export function clearWay(flat: Flat3, from: V2, to: V2): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / STEP));
  return Array.from({ length: n }, (_x, k) => (k + 1) / n).every(t => canStand(flat, from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, 0.1));
}

function freeNear(flat: Flat3, room: number, at: V2): V2 | null {
  for (let r = 0.1; r < 6; r += 0.1) {
    const n = Math.ceil(r * 24);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const p: V2 = [at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r];
      if (roomIn(flat, ...p) === room && canStand(flat, ...p)) return p;
    }
  }
  return null;
}

export function nearStand(flat: Flat3, at: V2): V2 | null {
  if (canStand(flat, ...at)) return at;
  const i = roomIn(flat, ...at);
  if (i < 0) return null;
  const { mid } = flat.rooms[i];
  for (let k = 1; k <= 20; k++) {
    const p: V2 = [at[0] + ((mid[0] - at[0]) * k) / 20, at[1] + ((mid[1] - at[1]) * k) / 20];
    if (canStand(flat, ...p)) return p;
  }
  return freeNear(flat, i, at) ?? mid;
}

export interface Stand {
  at: V2;
  yaw: number;
  pitch: number;
}

const yawTo = (dx: number, dz: number): number => Math.atan2(dx, -dz);

export function standIn(flat: Flat3, room: number): Stand {
  const { mid, at } = flat.rooms[room];
  const doors = flat.gaps.filter(g => g.k === 'door' && g.rooms.includes(room)).flatMap((g): V2[] => {
    const off = g.rooms[0] === room ? -0.3 : g.deep + 0.3;
    return [[g.at[0] + g.n[0] * off, g.at[1] + g.n[1] * off]];
  });
  const things = flat.items.filter(q => q.room === room && q.h > 0.3);
  const spots = [...at.map((p): V2 => nearStand(flat, [p[0] + (mid[0] - p[0]) * 0.12, p[1] + (mid[1] - p[1]) * 0.12]) ?? mid), ...doors.flatMap((p): V2[] => {
    const near = nearStand(flat, p);
    return near ? [near] : [];
  })].filter(p => roomIn(flat, ...p) === room);
  const look = (p: V2): { at: V2; yaw: number; v: number } => {
    const far = at.reduce((b, q) => (Math.hypot(q[0] - p[0], q[1] - p[1]) > Math.hypot(b[0] - p[0], b[1] - p[1]) ? q : b), at[0]);
    const [dx, dz] = [(far[0] + mid[0]) / 2 - p[0], (far[1] + mid[1]) / 2 - p[1]];
    const len = Math.hypot(dx, dz) || 1;
    const shown = flat.marks.filter(m => m.room === room && m.k !== 'box' && ((m.at[0] - p[0]) * dx + (m.at[2] - p[1]) * dz) / len > 0.75 * Math.hypot(m.at[0] - p[0], m.at[2] - p[1])).length;
    const bright = flat.gaps.filter(g => g.k === 'win' && g.rooms.includes(room) && ((g.at[0] - p[0]) * dx + (g.at[1] - p[1]) * dz) / len > 0.6 * Math.hypot(g.at[0] - p[0], g.at[1] - p[1])).length;
    const wares = things.reduce((s, q) => {
      const [x, z] = [q.at[0] - p[0], q.at[1] - p[1]];
      const d = Math.hypot(x, z);
      return s + (d > 0.7 && (x * dx + z * dz) / len > 0.75 * d ? 0.35 : d < 0.7 ? -0.3 : 0);
    }, 0);
    const leaf = flat.gaps.some(g => g.k === 'door' && g.o && g.rooms[g.far ? 1 : 0] === room && Math.hypot(g.at[0] - p[0], g.at[1] - p[1]) < 1.5) ? 2 : 0;
    const open = hitWall(flat, [p[0], EYE, p[1]], [dx / len, 0, dz / len])?.t ?? 4;
    return { at: p, yaw: yawTo(dx, dz), v: Math.hypot(far[0] - p[0], far[1] - p[1]) + Math.min(4, open) * 0.7 - leaf + wares + shown * 0.4 + Math.min(1, bright) * 1.2 };
  };
  const best = (spots.length ? spots : [nearStand(flat, mid) ?? mid]).map(look).reduce((p, q) => (q.v > p.v ? q : p));
  return { at: best.at, yaw: best.yaw, pitch: flat.rooms[room].area < 5 ? -0.32 : -0.14 };
}

export function pickItem(flat: Flat3, c: Cam, aspect: number, nx: number, ny: number, max = Infinity): { item: Item3; t: number } | null {
  const d = rayOf(c, aspect, nx, ny);
  let best: { item: Item3; t: number } | null = null;
  flat.items.forEach(i => {
    const [cs, sn] = [Math.cos(i.a), Math.sin(i.a)];
    const [ox, oz] = [c.eye[0] - i.at[0], c.eye[2] - i.at[1]];
    const o: V3 = [ox * cs + oz * sn, c.eye[1], -ox * sn + oz * cs];
    const v: V3 = [d[0] * cs + d[2] * sn, d[1], -d[0] * sn + d[2] * cs];
    const lo: V3 = [-i.w / 2, 0, -i.d / 2];
    const hi: V3 = [i.w / 2, Math.max(i.h, 0.03), i.d / 2];
    let [t0, t1] = [0, max];
    for (let k = 0; k < 3; k++) {
      if (Math.abs(v[k]) < 1e-9) {
        if (o[k] < lo[k] || o[k] > hi[k]) return;
        continue;
      }
      const [p, q] = [(lo[k] - o[k]) / v[k], (hi[k] - o[k]) / v[k]].sort((x, y) => x - y);
      t0 = Math.max(t0, p);
      t1 = Math.min(t1, q);
    }
    if (t1 > t0 && t0 < (best?.t ?? max)) best = { item: i, t: t0 };
  });
  return best;
}

export function rulerSpot(flat: Flat3, c: Cam, w: number, h: number, x: number, y: number, over: boolean): V3 | null {
  const corners = flat.rooms.flatMap(r => r.at.flatMap((p): V3[] => (over ? [[p[0], 0, p[1]]] : [[p[0], 0, p[1]], [p[0], r.h, p[1]]])));
  const holes = flat.walls.flatMap(q => q.holes.flatMap(o => [o.x0, o.x1].flatMap(a => (over ? [wallSpot(q, a, 0)] : [wallSpot(q, a, o.y0), wallSpot(q, a, o.y1)]))));
  const near = [...corners, ...holes].flatMap(p => {
    const [nx, ny, z] = project(c, w / h, p);
    const off = Math.hypot(((nx + 1) / 2) * w - x, ((1 - ny) / 2) * h - y);
    return z > 0.05 && off <= PICK_PX * 0.8 && (over || seen(flat, c.eye, { at: p, wall: -1 }, false)) ? [{ p, off }] : [];
  }).sort((a, b) => a.off - b.off)[0];
  if (near) return near.p;
  const d = rayOf(c, w / h, (x / w) * 2 - 1, 1 - (y / h) * 2);
  const wall = over ? null : hitWall(flat, c.eye, d);
  const floor = hitFloor(c.eye, d);
  const t = wall && (!floor || wall.t < floor.t) ? wall.t : floor?.t;
  return t === undefined ? null : [c.eye[0] + d[0] * t, c.eye[1] + d[1] * t, c.eye[2] + d[2] * t];
}

function asideFrom(flat: Flat3, mid: V2, spot: V2, room: number): V2 {
  const off = (p: V2): number => Math.min(1.6, Math.hypot(p[0] - spot[0], p[1] - spot[1]));
  return Array.from({ length: 8 }, (_x, k) => (k * Math.PI) / 4)
    .map(a => walkTo(flat, mid, [mid[0] + Math.sin(a) * 1.8, mid[1] + Math.cos(a) * 1.8]))
    .filter(p => roomIn(flat, ...p) === room)
    .reduce((a, b) => (off(b) > off(a) + 0.01 ? b : a), mid);
}

export function standAt(flat: Flat3, m: Mark3): Stand | null {
  if (m.room < 0) return null;
  const { mid } = flat.rooms[m.room];
  const w = m.wall >= 0 ? flat.walls[m.wall] : null;
  const spot: V2 = [m.at[0], m.at[2]];
  const want: V2 = w ? [spot[0] + w.n[0] * 1.8, spot[1] + w.n[1] * 1.8] : mid;
  const close = w ? nearStand(flat, [spot[0] + w.n[0] * 0.4, spot[1] + w.n[1] * 0.4]) : null;
  const at = close && roomIn(flat, ...close) === m.room ? walkTo(flat, close, want) : asideFrom(flat, mid, spot, m.room);
  const [dx, dz] = [spot[0] - at[0], spot[1] - at[1]];
  const far = Math.hypot(dx, dz);
  return { at, yaw: far > 0.05 ? yawTo(dx, dz) : 0, pitch: clamp(Math.atan2(m.at[1] - EYE, Math.max(far, 0.3)), -PITCH_MAX, PITCH_MAX) };
}
