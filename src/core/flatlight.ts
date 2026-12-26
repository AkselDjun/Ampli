import type { Flat3, V2, V3 } from './flat3d';
import type { Piece } from './flatpen';
import { AT, STRIDE } from './flatpen';
import { insideRoom } from './roomplan';

export const TIMES = ['morning', 'day', 'evening'] as const;
export type DayTime = (typeof TIMES)[number];

const SUN: Record<DayTime, [number, number]> = { morning: [105, 24], day: [195, 46], evening: [280, 6] };

export function sunOf(time: DayTime, north = 0): V3 {
  const [az, up] = SUN[time].map(v => (v * Math.PI) / 180);
  const a = az + north;
  return [Math.sin(a) * Math.cos(up), Math.sin(up), -Math.cos(a) * Math.cos(up)];
}

interface Lit {
  at: V2[];
  round: boolean;
  spots: { p: V3; n: V3; s: number }[];
  lamps: V3[];
  dark: boolean;
  day: number;
  eve: number;
  gain: number;
}

const DAY_LOW = 0.2;
const DAY_GAIN = 2.4;
const MID_DAY = 0.58;
const LAMP_LOW = 0.34;
const LAMP_GAIN = 1.5;

const convex = (at: V2[]): boolean => {
  const turns = at.map((p, i) => {
    const [q, r] = [at[(i + 1) % at.length], at[(i + 2) % at.length]];
    return (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]);
  });
  return turns.every(t => t >= -1e-6) || turns.every(t => t <= 1e-6);
};

export function lightsOf(flat: Flat3): Lit[] {
  const airy = (i: number): boolean => i < 0 || flat.rooms[i].rail > 0;
  const rooms = flat.rooms.map((r, i): Lit => {
    const spots: Lit['spots'] = [];
    let area = 0;
    flat.gaps.forEach(g => {
      const mine = g.rooms[0] === i ? 0 : g.rooms[1] === i ? 1 : -1;
      if (mine < 0) return;
      const other = g.rooms[1 - mine];
      if (!(g.k === 'win' || (g.k === 'door' && other >= 0)) || (!airy(other) && g.k === 'door')) return;
      const s = g.w * (g.y1 - g.y0) * (airy(other) ? 1 : 0.5);
      const n: V2 = mine ? g.n : [-g.n[0], -g.n[1]];
      const base: V2 = mine ? [g.at[0] + g.n[0] * g.deep, g.at[1] + g.n[1] * g.deep] : g.at;
      area += s;
      const cols = Math.max(2, Math.min(4, Math.round(g.w / 0.6)));
      for (let a = 0; a < cols; a++) {
        for (let b = 0; b < 2; b++) {
          const x = ((a + 0.5) / cols - 0.5) * g.w;
          spots.push({ p: [base[0] + g.n[1] * x, g.y0 + (g.y1 - g.y0) * (b + 0.5) / 2, base[1] - g.n[0] * x], n: [n[0], 0, n[1]], s: s / cols / 2 });
        }
      }
    });
    const lamps = flat.marks.filter(m => m.k === 'l' && m.room === i).map((m): V3 => [m.at[0], Math.min(m.at[1], r.h) - 0.12, m.at[2]]);
    return {
      dark: !spots.length, at: r.at, round: convex(r.at), spots, lamps: lamps.length ? lamps : [[r.mid[0], r.h - 0.12, r.mid[1]]],
      day: r.rail ? 1 : Math.min(0.62, DAY_LOW + (area / Math.max(2, r.area)) * 1.5), eve: LAMP_LOW, gain: 1
    };
  });
  const lent = rooms.map(r => r.day);
  flat.gaps.filter(g => g.k === 'door' && g.rooms[1] >= 0).forEach(g => {
    const [a, b] = g.rooms;
    [[a, b], [b, a]].forEach(([to, from]) => {
      if (!rooms[to].spots.length) rooms[to].day = Math.max(rooms[to].day, DAY_LOW + (lent[from] - DAY_LOW) * 0.55);
    });
  });
  rooms.forEach((r, i) => {
    if (flat.rooms[i].rail) return;
    const seen = r.at.map(([x, z]): V3 => [x + (flat.rooms[i].mid[0] - x) * 0.4, 1.2, z + (flat.rooms[i].mid[1] - z) * 0.4])
      .flatMap(p => ([[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]] as V3[]).map(n => lightAt(r, p, n)[0]));
    r.gain = Math.min(1.8, Math.max(0.85, MID_DAY / (seen.reduce((s, v) => s + v, 0) / seen.length)));
  });
  return rooms;
}

function reaches(r: Lit, x: number, z: number, to: V3): boolean {
  if (r.round) return true;
  const flat = r.at.flat();
  for (let k = 1; k < 8; k++) {
    const t = 0.04 + (k / 8) * 0.92;
    if (!insideRoom(flat, x + (to[0] - x) * t, z + (to[2] - z) * t)) return false;
  }
  return true;
}

export function lightAt(r: Lit, p: V3, n: V3): [number, number] {
  let day = 0;
  r.spots.forEach(s => {
    const [dx, dy, dz] = [s.p[0] - p[0], s.p[1] - p[1], s.p[2] - p[2]];
    const d2 = dx * dx + dy * dy + dz * dz + 0.12;
    const d = Math.sqrt(d2);
    const here = (dx * n[0] + dy * n[1] + dz * n[2]) / d;
    const there = -(dx * s.n[0] + dz * s.n[2]) / d;
    if (here > 0 && there > 0 && reaches(r, p[0], p[2], s.p)) day += (here * there * s.s) / (Math.PI * d2);
  });
  let eve = 0;
  r.lamps.forEach(l => {
    const [dx, dy, dz] = [l[0] - p[0], l[1] - p[1], l[2] - p[2]];
    const d2 = dx * dx + dy * dy + dz * dz + 0.35;
    const here = Math.max(0, (dx * n[0] + dy * n[1] + dz * n[2]) / Math.sqrt(d2)) * 0.85 + 0.15;
    if (reaches(r, p[0], p[2], l)) eve += here / d2;
  });
  const tilt = 0.86 + n[1] * 0.14;
  const own = r.dark ? Math.min(0.6, (eve * 1.1) / Math.sqrt(r.lamps.length)) : 0;
  return [Math.min(1.25, (r.day * tilt + own + Math.min(0.75, day * DAY_GAIN)) * r.gain), r.eve * tilt + Math.min(0.95, (eve * LAMP_GAIN) / Math.sqrt(r.lamps.length))];
}

const LIT = ['floor', 'wall', 'ceil', 'item', 'mark', 'glass'];

export function bakeLight(flat: Flat3, pieces: Piece[]): void {
  const rooms = lightsOf(flat);
  pieces.filter(p => LIT.includes(p.layer)).forEach(({ data, n }) => {
    const known = new Map<string, [number, number]>();
    for (let i = 0; i < n; i++) {
      const at = i * STRIDE;
      const r = rooms[data[at + AT.extra + 2]];
      if (!r) {
        data[at + AT.bake] = 1;
        data[at + AT.bake + 1] = 0.12;
        continue;
      }
      const v: number[] = [];
      for (let k = 0; k < 6; k++) v.push(Math.round(data[at + k] * (k < 3 ? 12 : 4)));
      const key = v.join();
      let got = known.get(key);
      if (!got) {
        got = lightAt(r, [data[at], data[at + 1], data[at + 2]], [data[at + 3], data[at + 4], data[at + 5]]);
        known.set(key, got);
      }
      data[at + AT.bake] = got[0];
      data[at + AT.bake + 1] = got[1];
    }
  });
}
