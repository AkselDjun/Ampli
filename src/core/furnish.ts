import type { Flat3, Gap3, Item3, V2, Wall3 } from './flat3d';
import type { ItemKind, PlanItem } from './planpoints';
import type { RoomKind } from './roomkinds';
import { insideRoom } from './roomplan';
import { kindOf } from './roomkinds';
import { nid } from './ids';

export interface Ware {
  name: string;
  w: number;
  d: number;
  h: number;
  set: 'sleep' | 'sit' | 'work' | 'store' | 'cook' | 'wash' | 'more';
  loose?: true;
  under?: true;
}

export const WARES: Record<ItemKind, Ware> = {
  bed: { name: 'Кровать', w: 1.6, d: 2.1, h: 1.05, set: 'sleep' },
  cot: { name: 'Детская кроватка', w: 1.25, d: 0.65, h: 0.95, set: 'sleep' },
  night: { name: 'Тумба', w: 0.45, d: 0.4, h: 0.5, set: 'sleep' },
  wardrobe: { name: 'Шкаф', w: 1.6, d: 0.6, h: 2.3, set: 'store' },
  dresser: { name: 'Комод', w: 1, d: 0.45, h: 0.85, set: 'store' },
  sofa: { name: 'Диван', w: 2.2, d: 0.95, h: 0.85, set: 'sit' },
  chair: { name: 'Кресло', w: 0.8, d: 0.85, h: 0.85, set: 'sit', loose: true },
  seat: { name: 'Стул', w: 0.45, d: 0.5, h: 0.85, set: 'sit', loose: true },
  tv: { name: 'Телевизор с тумбой', w: 1.6, d: 0.42, h: 1.36, set: 'sit' },
  coffee: { name: 'Журнальный столик', w: 1, d: 0.55, h: 0.42, set: 'sit', loose: true },
  table: { name: 'Обеденный стол', w: 1.2, d: 0.75, h: 0.75, set: 'cook', loose: true },
  desk: { name: 'Рабочий стол', w: 1.2, d: 0.6, h: 0.75, set: 'work' },
  shelf: { name: 'Стеллаж', w: 0.8, d: 0.35, h: 1.9, set: 'store' },
  kit: { name: 'Кухонный шкаф', w: 0.6, d: 0.6, h: 0.9, set: 'cook' },
  sink: { name: 'Мойка', w: 0.6, d: 0.6, h: 0.9, set: 'cook' },
  stove: { name: 'Плита', w: 0.6, d: 0.6, h: 0.9, set: 'cook' },
  fridge: { name: 'Холодильник', w: 0.6, d: 0.65, h: 1.9, set: 'cook' },
  washer: { name: 'Стиральная машина', w: 0.6, d: 0.55, h: 0.85, set: 'wash' },
  bath: { name: 'Ванна', w: 1.7, d: 0.7, h: 0.58, set: 'wash' },
  shower: { name: 'Душевая кабина', w: 0.9, d: 0.9, h: 2, set: 'wash' },
  toilet: { name: 'Унитаз', w: 0.38, d: 0.66, h: 0.8, set: 'wash' },
  basin: { name: 'Раковина', w: 0.6, d: 0.46, h: 0.85, set: 'wash' },
  shoe: { name: 'Обувница', w: 0.8, d: 0.35, h: 0.5, set: 'store' },
  rug: { name: 'Ковёр', w: 2, d: 1.4, h: 0.012, set: 'more', loose: true, under: true },
  plant: { name: 'Растение', w: 0.5, d: 0.5, h: 1.1, set: 'more', loose: true },
  rad: { name: 'Радиатор', w: 1, d: 0.1, h: 0.5, set: 'more' },
  vent: { name: 'Вентканал', w: 0.4, d: 0.25, h: 2.7, set: 'more' },
  post: { name: 'Колонна', w: 0.4, d: 0.4, h: 2.7, set: 'more', loose: true }
};

export const WARE_SETS: Record<Ware['set'], string> = { sleep: 'Спальня', sit: 'Гостиная', cook: 'Кухня', wash: 'Санузел', work: 'Кабинет', store: 'Хранение', more: 'Прочее' };

export type Body = Pick<Item3, 'k' | 'at' | 'w' | 'd' | 'h' | 'a'>;

const EPS = 0.004;
const GAP = 0.01;
const WAY = 0.3;
const TALL = 1.2;
const GRID = 0.1;
const STEP = 0.05;
const DOOR_FREE = 0.6;
const SNAP_WALL = 0.28;
const SNAP_SIDE = 0.09;

const rightOf = (a: number): V2 => [Math.cos(a), Math.sin(a)];
export const frontOf = (a: number): V2 => [-Math.sin(a), Math.cos(a)];

export function cornersOf(b: Pick<Body, 'at' | 'w' | 'd' | 'a'>, grow = 0): V2[] {
  const [r, f] = [rightOf(b.a), frontOf(b.a)];
  const [x, z] = [b.w / 2 + grow, b.d / 2 + grow];
  return ([[-x, -z], [x, -z], [x, z], [-x, z]] as V2[]).map(([p, q]) => [b.at[0] + r[0] * p + f[0] * q, b.at[1] + r[1] * p + f[1] * q]);
}

export function overlap(a: V2[], b: V2[], slack = EPS): boolean {
  return [a, b].every(poly => poly.every((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const n: V2 = [(q[1] - p[1]) / len, -(q[0] - p[0]) / len];
    const span = (at: V2[]): V2 => at.reduce<V2>(([lo, hi], [x, z]) => [Math.min(lo, x * n[0] + z * n[1]), Math.max(hi, x * n[0] + z * n[1])], [Infinity, -Infinity]);
    const [[lo1, hi1], [lo2, hi2]] = [span(a), span(b)];
    return Math.min(hi1, hi2) - Math.max(lo1, lo2) > slack;
  }));
}

const strip = (at: V2, n: V2, w: number, from: number, to: number): V2[] => {
  const [rx, rz] = [(n[1] * w) / 2, (-n[0] * w) / 2];
  return [[at[0] - rx + n[0] * from, at[1] - rz + n[1] * from], [at[0] + rx + n[0] * from, at[1] + rz + n[1] * from], [at[0] + rx + n[0] * to, at[1] + rz + n[1] * to], [at[0] - rx + n[0] * to, at[1] - rz + n[1] * to]];
};

export function doorZones(flat: Flat3): V2[][] {
  return flat.gaps.filter(g => g.k === 'door').flatMap((g: Gap3): V2[][] => [
    strip(g.at, g.n, g.w, -(g.o && !g.far ? Math.max(DOOR_FREE, g.w) : DOOR_FREE), 0),
    strip(g.at, g.n, g.w, g.deep, g.deep + (g.o && g.far ? Math.max(DOOR_FREE, g.w) : DOOR_FREE))
  ]);
}

const TUCK = 0.25;
const topped = (k: ItemKind): boolean => k === 'table' || k === 'desk';
const tucks = (a: Body, b: Body): boolean => (a.k === 'seat' && topped(b.k)) || (b.k === 'seat' && topped(a.k));

export type Clash = 'wall' | 'item' | 'door' | 'window';

export function clashOf(flat: Flat3, b: Body, others: Body[]): Clash | null {
  const own = cornersOf(b, -EPS);
  const room = flat.rooms.find(r => insideRoom(r.at.flat(), ...b.at));
  if (!room) return 'wall';
  const at = room.at.flat();
  if (!own.every((p, i) => {
    const q = own[(i + 1) % 4];
    return [0, 0.25, 0.5, 0.75].every(t => insideRoom(at, p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t));
  }) || room.at.some(([x, z]) => insideRoom(own.flat(), x, z))) return 'wall';
  if (WARES[b.k].under) return null;
  if (others.some(o => !WARES[o.k].under && (tucks(b, o) ? overlap(cornersOf(b, b.k === 'seat' ? 0 : -TUCK), cornersOf(o, o.k === 'seat' ? 0 : -TUCK)) : overlap(own, cornersOf(o))))) return 'item';
  if (doorZones(flat).some(z => overlap(own, z, 0.02))) return 'door';
  if (b.h > TALL && b.k !== 'vent' && b.k !== 'post' && b.k !== 'plant' && b.k !== 'tv') {
    if (flat.gaps.some(g => g.k === 'win' && [strip(g.at, g.n, g.w, -0.5, 0), strip(g.at, g.n, g.w, g.deep, g.deep + 0.5)].some(z => overlap(own, z, 0.03)))) return 'window';
  }
  return null;
}

export const CLASH_TEXT: Record<Clash, string> = {
  wall: 'Не помещается: мешает стена', item: 'Не помещается: мешает другой предмет', door: 'Мешает двери или проходу', window: 'Закрывает окно'
};

export function passable(flat: Flat3, room: number, items: Body[]): boolean {
  const r = flat.rooms[room];
  const at = r.at.flat();
  const doors = flat.gaps.filter(g => g.k === 'door' && g.rooms.includes(room)).map((g): V2 => {
    const first = g.rooms[0] === room;
    const off = first ? -0.35 : g.deep + 0.35;
    return [g.at[0] + g.n[0] * off, g.at[1] + g.n[1] * off];
  });
  if (!doors.length) return true;
  const xs = r.at.map(p => p[0]);
  const zs = r.at.map(p => p[1]);
  const [x0, z0] = [Math.min(...xs), Math.min(...zs)];
  const [nx, nz] = [Math.ceil((Math.max(...xs) - x0) / GRID) + 1, Math.ceil((Math.max(...zs) - z0) / GRID) + 1];
  const solid = items.filter(i => !WARES[i.k].under).map(i => ({ c: Math.cos(i.a), s: Math.sin(i.a), i }));
  const free = new Uint8Array(nx * nz);
  let all = 0;
  for (let i = 0; i < nx; i++) {
    for (let k = 0; k < nz; k++) {
      const [x, z] = [x0 + i * GRID, z0 + k * GRID];
      if (![[0, 0], [WAY * 0.8, 0], [-WAY * 0.8, 0], [0, WAY * 0.8], [0, -WAY * 0.8]].every(([dx, dz]) => insideRoom(at, x + dx, z + dz))) continue;
      const hit = solid.some(({ c, s, i: q }) => {
        const [dx, dz] = [x - q.at[0], z - q.at[1]];
        const [lx, lz] = [Math.abs(dx * c + dz * s) - q.w / 2, Math.abs(-dx * s + dz * c) - q.d / 2];
        return Math.hypot(Math.max(0, lx), Math.max(0, lz)) < WAY - 0.02;
      });
      if (hit) continue;
      free[i * nz + k] = 1;
      all++;
    }
  }
  const near = (p: V2): number => {
    let best = -1;
    let far = 0.4;
    for (let i = 0; i < nx; i++) {
      for (let k = 0; k < nz; k++) {
        const d = Math.hypot(x0 + i * GRID - p[0], z0 + k * GRID - p[1]);
        if (free[i * nz + k] && d < far) {
          far = d;
          best = i * nz + k;
        }
      }
    }
    return best;
  };
  const from = doors.map(near);
  if (from.some(v => v < 0)) return false;
  const seen = new Uint8Array(nx * nz);
  const queue = [from[0]];
  seen[from[0]] = 1;
  let got = 0;
  while (queue.length) {
    const c = queue.pop() as number;
    got++;
    const [i, k] = [Math.floor(c / nz), c % nz];
    [[i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]].forEach(([a, b]) => {
      const n = a * nz + b;
      if (a >= 0 && b >= 0 && a < nx && b < nz && free[n] && !seen[n]) {
        seen[n] = 1;
        queue.push(n);
      }
    });
  }
  return from.every(v => seen[v]) && got >= all * 0.75;
}

const angleOf = (n: V2): number => Math.atan2(-n[0], n[1]);
const onWall = (w: Wall3, x: number, d: number, off = GAP): V2 => [w.a[0] + w.dir[0] * x + w.n[0] * (d / 2 + off), w.a[1] + w.dir[1] * x + w.n[1] * (d / 2 + off)];

class Room {
  got: Body[] = [];
  walls: Wall3[];

  constructor(private flat: Flat3, public i: number, private kept: Body[]) {
    this.walls = flat.walls.filter(w => w.room === i && w.len > 0.3);
  }

  get all(): Body[] {
    return [...this.kept, ...this.got];
  }

  ok(b: Body, more: Body[] = [], walk = true): boolean {
    return !clashOf(this.flat, b, [...this.all, ...more]) && insideRoom(this.flat.rooms[this.i].at.flat(), ...b.at) && (!walk || passable(this.flat, this.i, [...this.all, ...more, b]));
  }

  has(w: Wall3, k: 'door' | 'win'): boolean {
    return w.holes.some(h => h.k === k);
  }

  wall(k: ItemKind, sizes: Partial<Body>[], score: (w: Wall3, x: number, b: Body) => number, more: (b: Body) => Body[] = () => []): Body | null {
    for (const s of sizes) {
      const ware = WARES[k];
      const [wide, d, h] = [s.w ?? ware.w, s.d ?? ware.d, s.h ?? ware.h];
      const spots = this.walls.flatMap(w => {
        const n = Math.floor((w.len - wide - GAP * 2) / STEP);
        return w.len < wide + GAP * 2 ? [] : Array.from({ length: n + 2 }, (_x, i) => {
          const x = i > n ? w.len - wide / 2 - GAP : wide / 2 + GAP + i * STEP;
          const b: Body = { k, at: onWall(w, x, d), w: wide, d, h, a: angleOf(w.n) };
          return { b, v: score(w, x, b) };
        });
      }).filter(q => q.v > -Infinity).sort((p, q) => q.v - p.v);
      let tries = 0;
      for (const { b } of spots) {
        const extra = more(b);
        if (![b, ...extra].every((q, i, all) => this.ok(q, all.slice(0, i), false))) continue;
        if (tries++ > 14) break;
        if (!passable(this.flat, this.i, [...this.all, b, ...extra])) continue;
        this.got.push(b, ...extra);
        return b;
      }
    }
    return null;
  }

  loose(b: Body): boolean {
    if (!this.ok(b, [], !WARES[b.k].under)) return false;
    this.got.push(b);
    return true;
  }
}

const toDoor = (flat: Flat3, i: number, at: V2): number => Math.min(9, ...flat.gaps.filter(g => g.k === 'door' && g.rooms.includes(i)).map(g => Math.hypot(g.at[0] - at[0], g.at[1] - at[1])));
const inCorner = (w: Wall3, x: number, b: Body): number => (Math.min(x - b.w / 2, w.len - x - b.w / 2) < 0.03 ? 1 : 0);
const besides = (b: Body, k: ItemKind, side: number, front = 0, gap = 0.03): Body => {
  const s = WARES[k];
  const [r, f] = [rightOf(b.a), frontOf(b.a)];
  const [dx, dz] = [side * (b.w / 2 + s.w / 2 + gap), -b.d / 2 + s.d / 2 + front];
  return { k, w: s.w, d: s.d, h: s.h, a: b.a, at: [b.at[0] + r[0] * dx + f[0] * dz, b.at[1] + r[1] * dx + f[1] * dz] };
};
const before = (b: Body, k: ItemKind, gap: number, size: Partial<Body> = {}, back = false, side = 0): Body => {
  const s = { ...WARES[k], ...size };
  const [f, r] = [frontOf(b.a), rightOf(b.a)];
  const off = b.d / 2 + gap + s.d / 2;
  return { k, w: s.w, d: s.d, h: s.h, a: b.a + (back ? Math.PI : 0), at: [b.at[0] + f[0] * off + r[0] * side, b.at[1] + f[1] * off + r[1] * side] };
};

function sideways(q: Room, flat: Flat3): void {
  const spots = [1.4, 1.2, 0.9].flatMap(w => q.walls.filter(v => v.len >= 2.05).flatMap(v => {
    const n = Math.floor((v.len - 2 - GAP * 2) / 0.1);
    return Array.from({ length: n + 1 }, (_x, i) => GAP + 1 + i * 0.1).flatMap(x => [1, -1].map((turn): { b: Body; v: number } => {
      const b: Body = { k: 'bed', w, d: 2, h: 0.95, a: angleOf(v.n) + (turn * Math.PI) / 2, at: onWall(v, x, w) };
      return { b, v: w * 3 + toDoor(flat, q.i, b.at) * 0.5 - (x < 1.1 || x > v.len - 1.1 ? 0 : 0.4) };
    }));
  })).sort((a, b) => b.v - a.v);
  const hit = spots.filter(s => q.ok(s.b, [], false)).slice(0, 14).find(s => q.ok(s.b));
  if (hit) q.got.push(hit.b);
}

function sleep(q: Room, flat: Flat3, sizes: Partial<Body>[]): void {
  const bed = q.wall('bed', sizes, (w, x, b) => -Math.abs(x - w.len / 2) + toDoor(flat, q.i, b.at) * 0.5 - (q.has(w, 'win') ? 3 : 0) - (q.has(w, 'door') ? 2 : 0));
  if (!bed) {
    sideways(q, flat);
    return;
  }
  [-1, 1].forEach(s => {
    const n = besides(bed, 'night', s);
    if (q.ok(n)) q.got.push(n);
  });
  const f = frontOf(bed.a);
  q.loose({ k: 'rug', w: Math.min(2.4, bed.w + 1), d: 1.4, h: 0.012, a: bed.a, at: [bed.at[0] + f[0] * 0.65, bed.at[1] + f[1] * 0.65] });
}

const store = (q: Room, k: ItemKind, sizes: number[]): Body | null =>
  q.wall(k, sizes.map(w => ({ w })), (w, x, b) => inCorner(w, x, b) * 2 + (q.has(w, 'door') ? 0.6 : 0) - (q.has(w, 'win') ? 2 : 0));

function lounge(q: Room, flat: Flat3): void {
  const across = (b: Body): Body | null => {
    const f = frontOf(b.a);
    const w = q.walls.filter(v => v.n[0] * f[0] + v.n[1] * f[1] < -0.95).map(v => {
      const x = (b.at[0] - v.a[0]) * v.dir[0] + (b.at[1] - v.a[1]) * v.dir[1];
      const far = (b.at[0] - v.a[0]) * v.n[0] + (b.at[1] - v.a[1]) * v.n[1];
      return { v, x, far };
    }).filter(o => o.x > 0.5 && o.x < o.v.len - 0.5 && o.far > 1.9 && o.far < 5.5).sort((o, p) => o.far - p.far)[0];
    if (!w) return null;
    const wide = Math.min(1.6, w.v.len - 0.1);
    const x = Math.min(w.v.len - wide / 2 - GAP, Math.max(wide / 2 + GAP, w.x));
    return { k: 'tv', w: wide, d: 0.42, h: 1.36, a: angleOf(w.v.n), at: onWall(w.v, x, 0.42) };
  };
  const base = (w: Wall3, x: number, b: Body): number => -Math.abs(x - w.len / 2) * 0.6 - (q.has(w, 'win') ? 1.2 : 0) + toDoor(flat, q.i, b.at) * 0.3;
  const sofa = q.wall('sofa', [{ w: 2.4 }, { w: 2.2 }, { w: 1.8 }, { w: 1.5 }], (w, x, b) => (across(b) ? base(w, x, b) : -Infinity), b => {
    const t = across(b);
    return t ? [t] : [];
  }) ?? q.wall('sofa', [{ w: 2.2 }, { w: 1.8 }, { w: 1.5 }], base);
  if (sofa) {
    q.loose({ ...before(sofa, 'rug', -0.35, { w: 2.3, d: 1.6 }) });
    q.loose(before(sofa, 'coffee', 0.38));
  }
  store(q, 'shelf', [1.2, 0.8]);
}

function cook(q: Room, flat: Flat3): boolean {
  const units: ItemKind[][] = [['fridge', 'kit', 'sink', 'kit', 'stove', 'kit', 'kit'], ['fridge', 'kit', 'sink', 'kit', 'stove', 'kit'], ['fridge', 'sink', 'kit', 'stove', 'kit'], ['fridge', 'sink', 'kit', 'stove'], ['fridge', 'sink', 'stove'], ['sink', 'stove']];
  for (const set of units) {
    const wide = set.reduce((s, k) => s + WARES[k].w, 0);
    const spots = q.walls.filter(w => w.len >= wide + GAP * 2).flatMap(w => [false, true].flatMap(back => [0, 1].map(end => ({ w, back, x0: end ? w.len - wide - GAP : GAP })))).map(o => {
      let x = o.x0;
      const all = (o.back ? [...set].reverse() : set).map((k): Body => {
        const s = WARES[k];
        const b: Body = { k, w: s.w, d: s.d, h: s.h, a: angleOf(o.w.n), at: onWall(o.w, x + s.w / 2, s.d) };
        x += s.w;
        return b;
      });
      const fridge = all.find(b => b.k === 'fridge');
      return { all, v: (q.has(o.w, 'win') ? -0.6 : 0) + (q.has(o.w, 'door') ? -0.8 : 0) - (fridge ? toDoor(flat, q.i, fridge.at) * 0.05 : 0) };
    }).sort((a, b) => b.v - a.v);
    const hit = spots.find(({ all }) => all.every((b, i) => q.ok(b, all.slice(0, i), false)) && passable(flat, q.i, [...q.all, ...all]));
    if (hit) {
      q.got.push(...hit.all);
      return true;
    }
  }
  return false;
}

function dine(q: Room, flat: Flat3, wide = [1.6, 1.2, 0.9]): void {
  const r = flat.rooms[q.i];
  const xs = r.at.map(p => p[0]);
  const zs = r.at.map(p => p[1]);
  const spots: { all: Body[]; v: number }[] = [];
  wide.forEach(w => [0, Math.PI / 2].forEach(a => {
    for (let x = Math.min(...xs) + 0.5; x < Math.max(...xs) - 0.4; x += 0.2) {
      for (let z = Math.min(...zs) + 0.5; z < Math.max(...zs) - 0.4; z += 0.2) {
        const t: Body = { k: 'table', w, d: 0.75, h: 0.75, a, at: [x, z] };
        const n = w > 1.3 ? [-0.38, 0.38] : [0];
        const seats = n.flatMap(s => [before(t, 'seat', -0.12, {}, true, s), { ...before({ ...t, a: a + Math.PI }, 'seat', -0.12, {}, true, -s) }]);
        const near = Math.min(...q.all.filter(b => b.k === 'kit' || b.k === 'sink').map(b => Math.hypot(b.at[0] - x, b.at[1] - z)), 6);
        spots.push({ all: [t, ...seats], v: w * 2 - Math.abs(near - 2) * 0.6 });
      }
    }
  }));
  const fits = spots.sort((p, o) => o.v - p.v).filter(({ all: [t, ...seats] }) => q.ok(t, [], false) && seats.every(s => q.ok(s, [], false))).slice(0, 12);
  const hit = fits.find(({ all }) => passable(flat, q.i, [...q.all, ...all]));
  if (hit) q.got.push(...hit.all);
}

function wash(q: Room, flat: Flat3, loo: boolean, tub: boolean): void {
  const corner = (w: Wall3, x: number, b: Body): number => inCorner(w, x, b) * 2 + toDoor(flat, q.i, b.at) * 0.4;
  const small = flat.rooms[q.i].area < 3;
  if (tub) {
    const done = q.wall('bath', small ? [{ w: 1.5 }] : [{ w: 1.7 }, { w: 1.5 }], corner);
    if (!done) q.wall('shower', [{ w: 0.9, d: 0.9 }, { w: 0.8, d: 0.8 }], corner);
  }
  if (loo) q.wall('toilet', [{}], (w, x, b) => -Math.abs(Math.min(x, w.len - x) - 0.42) + toDoor(flat, q.i, b.at) * 0.4);
  q.wall('basin', tub ? [{ w: 0.8 }, { w: 0.6 }, { w: 0.45, d: 0.36 }] : [{ w: 0.45, d: 0.36 }], (w, x, b) => inCorner(w, x, b) + toDoor(flat, q.i, b.at) * 0.1);
  if (tub) q.wall('washer', [{}, { d: 0.45 }], corner);
}

const RULES: Partial<Record<RoomKind, (q: Room, flat: Flat3) => void>> = {
  bedroom: (q, f) => {
    sleep(q, f, [{ w: 1.8 }, { w: 1.6 }, { w: 1.4 }, { w: 0.9 }]);
    store(q, 'wardrobe', [2.4, 2, 1.6, 1.2, 0.8]);
    store(q, 'dresser', [1.2, 0.8]);
  },
  child: (q, f) => {
    sleep(q, f, [{ w: 0.9, d: 2 }]);
    const desk = q.wall('desk', [{ w: 1.2 }, { w: 1 }], (w, _x, b) => (q.has(w, 'win') ? 1 : 0) + toDoor(f, q.i, b.at) * 0.2);
    if (desk) q.loose(before(desk, 'seat', -0.15, {}, true));
    store(q, 'wardrobe', [1.6, 1.2, 0.8]);
    store(q, 'shelf', [0.8]);
  },
  living: lounge,
  room: lounge,
  kl: (q, f) => {
    cook(q, f);
    dine(q, f);
    lounge(q, f);
  },
  kitchen: (q, f) => {
    if (cook(q, f)) dine(q, f, [1.2, 0.9]);
  },
  dining: (q, f) => dine(q, f),
  study: (q, f) => {
    const desk = q.wall('desk', [{ w: 1.4 }, { w: 1.2 }], (w, _x, b) => (q.has(w, 'win') ? 1 : 0) + toDoor(f, q.i, b.at) * 0.2);
    if (desk) q.loose(before(desk, 'seat', -0.15, {}, true));
    store(q, 'shelf', [1.2, 0.8]);
    q.wall('sofa', [{ w: 1.8 }, { w: 1.5 }], (w, x) => -Math.abs(x - w.len / 2));
  },
  bath: (q, f) => wash(q, f, false, true),
  toilet: (q, f) => wash(q, f, true, true),
  wc: (q, f) => wash(q, f, true, false),
  laundry: q => {
    q.wall('washer', [{}], inCorner);
    store(q, 'shelf', [0.8]);
  },
  hall: q => {
    store(q, 'wardrobe', [1.6, 1.2, 0.8]);
    store(q, 'shoe', [0.8]);
  },
  wardrobe: q => {
    store(q, 'wardrobe', [2.4, 2, 1.6, 1.2]);
    store(q, 'shelf', [1.2, 0.8]);
  },
  storage: q => { store(q, 'shelf', [1.2, 0.8]); }
};

const PLANTED: readonly RoomKind[] = ['living', 'room', 'bedroom', 'kl', 'balcony', 'study'];

export function furnishRoom(flat: Flat3, i: number, kept: Body[] = []): Body[] {
  const kind = kindOf(flat.rooms[i].name);
  const q = new Room(flat, i, kept);
  if (!flat.rooms[i].rail && kind !== 'balcony' && kind !== 'terrace') {
    flat.gaps.filter(g => g.k === 'win' && g.rooms[0] === i && g.out && g.y0 > 0.6).forEach(g => {
      const w = Math.min(1.2, Math.max(0.5, Math.round(g.w * 7) / 10));
      const b: Body = { k: 'rad', w, d: 0.1, h: Math.min(0.5, g.y0 - 0.2), a: angleOf([-g.n[0], -g.n[1]]), at: [g.at[0] - g.n[0] * 0.09, g.at[1] - g.n[1] * 0.09] };
      if (!clashOf(flat, b, q.all)) q.got.push(b);
    });
  }
  RULES[kind]?.(q, flat);
  if (PLANTED.includes(kind)) {
    const light = flat.gaps.filter(g => g.k === 'win' && g.rooms.includes(i));
    q.wall('plant', [{}, { w: 0.35, d: 0.35, h: 0.8 }], (w, x, b) => inCorner(w, x, b) * 2 - Math.min(6, ...light.map(g => Math.hypot(g.at[0] - b.at[0], g.at[1] - b.at[1]))));
  }
  return q.got;
}

const round = (v: number, k: number): number => Math.round(v * k) / k;

export const toPlan = (flat: Flat3, b: Body, id = nid()): PlanItem => {
  const deg = round((((b.a * 180) / Math.PI) % 360 + 360) % 360, 10) % 360;
  return { id, k: b.k, x: round(b.at[0] / flat.unit + flat.mid[0], 100), y: round(b.at[1] / flat.unit + flat.mid[1], 100), w: Math.round(b.w * 1000), d: Math.round(b.d * 1000), h: Math.round(b.h * 1000), ...(deg ? { a: deg } : {}) };
};

export function furnishFlat(flat: Flat3, only?: number): Body[] {
  const out: Body[] = [];
  flat.rooms.forEach((_r, i) => {
    if (only !== undefined && only !== i) return;
    out.push(...furnishRoom(flat, i, [...flat.items.filter(q => q.room === i)]));
  });
  return out;
}

export function snapItem(flat: Flat3, b: Body, others: Body[]): Body {
  const room = flat.rooms.findIndex(r => insideRoom(r.at.flat(), ...b.at));
  if (room < 0) return b;
  const walls = flat.walls.filter(w => w.room === room);
  const loose = WARES[b.k].loose === true;
  const near = walls.map(w => {
    const x = (b.at[0] - w.a[0]) * w.dir[0] + (b.at[1] - w.a[1]) * w.dir[1];
    const off = (b.at[0] - w.a[0]) * w.n[0] + (b.at[1] - w.a[1]) * w.n[1];
    return { w, x, off };
  }).filter(q => q.x > -0.1 && q.x < q.w.len + 0.1 && q.off > 0).sort((p, q) => p.off - q.off);
  const [best] = near;
  const reach = loose ? 0.12 : SNAP_WALL;
  let out = b;
  if (best && !loose && best.off - b.d / 2 < reach) {
    const half = b.w / 2 + GAP;
    let x = best.x;
    if (best.w.len >= b.w + GAP * 2) x = x - half < SNAP_SIDE ? half : best.w.len - x - half < SNAP_SIDE ? best.w.len - half : x;
    out = { ...b, a: angleOf(best.w.n), at: onWall(best.w, x, b.d) };
  } else {
    const ext = (w: Wall3): number => cornersOf({ ...b, at: [0, 0] }).reduce((m, [x, z]) => Math.max(m, -(x * w.n[0] + z * w.n[1])), 0);
    near.slice(0, 3).forEach(({ w }) => {
      const off = (out.at[0] - w.a[0]) * w.n[0] + (out.at[1] - w.a[1]) * w.n[1] - ext(w);
      if (Math.abs(off - GAP) < reach) out = { ...out, at: [out.at[0] - w.n[0] * (off - GAP), out.at[1] - w.n[1] * (off - GAP)] };
    });
  }
  const r = rightOf(out.a);
  const side = others.filter(o => !WARES[o.k].under && Math.abs(Math.sin(o.a - out.a)) < 0.02 && Math.abs((o.at[0] - out.at[0]) * -r[1] + (o.at[1] - out.at[1]) * r[0]) < 0.4).map(o => {
    const d = (o.at[0] - out.at[0]) * r[0] + (o.at[1] - out.at[1]) * r[1];
    return d - Math.sign(d) * ((o.w + out.w) / 2 + 0.001);
  }).sort((p, q) => Math.abs(p) - Math.abs(q))[0];
  return !WARES[b.k].under && side !== undefined && Math.abs(side) < SNAP_SIDE ? { ...out, at: [out.at[0] + r[0] * side, out.at[1] + r[1] * side] } : out;
}

export function placeNew(flat: Flat3, room: number, k: ItemKind): Body {
  const q = new Room(flat, room, flat.items);
  const { w, d, h } = WARES[k];
  const size = { w, d, h: k === 'vent' || k === 'post' ? flat.rooms[room].h : h };
  const [mx, mz] = flat.rooms[room].mid;
  if (!WARES[k].loose) {
    const got = q.wall(k, [size], (_w, _x, b) => toDoor(flat, room, b.at) * 0.2 - Math.hypot(b.at[0] - mx, b.at[1] - mz) * 0.1);
    if (got) return got;
  }
  const base: Body = { k, ...size, a: 0, at: [mx, mz] };
  for (let r = 0; r < 5; r += 0.15) {
    const n = Math.max(1, Math.ceil(r * 12));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const b: Body = { ...base, at: [mx + Math.cos(a) * r, mz + Math.sin(a) * r] };
      if (q.ok(b, [], false)) return b;
    }
  }
  return base;
}
