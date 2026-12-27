import type { PlanPass } from './planlabels';
import { edgesOf, insideRoom, roomArea } from './roomplan';

export interface Sign {
  t: string;
  x: number;
  y: number;
  h: number;
  up: boolean;
}

export interface Sizes {
  mm: number;
  n: number;
  areas: (number | undefined)[];
  sides: number[][];
}

interface Vote {
  sign: number;
  room: number;
  mm: number;
  area?: number;
  side?: { i: number; size: number };
}

const NEAR = 0.025;
const SURE = 0.05;
const AREA_LOW = 0.5;
const AREA_HIGH = 150;
const SIDE_LOW = 500;
const SIDE_HIGH = 25000;
const SPREAD = 2.6;
const AREA_WEIGHT = 2;
const ENOUGH = 4;
const FAR_COST = 2;
const GAP = 1.2;

export function signsOf(passes: PlanPass[], place: (p: PlanPass, x: number, y: number) => [number, number]): Sign[] {
  const out: Sign[] = [];
  for (const p of passes) for (const line of p.lines) {
    const words = line.map(w => ({ ...w, t: w.t.replace(/[^\d.,]/g, ' ').trim() }));
    for (let i = 0; i < words.length; i++) {
      let w = words[i];
      const next = words[i + 1];
      if (/^\d{1,2}$/.test(w.t) && next && /^\d{3}$/.test(next.t) && next.x - w.x - w.w < w.h * GAP) {
        w = { ...w, t: w.t + next.t, w: next.x + next.w - w.x };
        i++;
      } else if (/^\d{1,2}[.,]$/.test(w.t) && next && /^\d{1,2}$/.test(next.t) && next.x - w.x - w.w < w.h * GAP) {
        w = { ...w, t: w.t + next.t, y: Math.min(w.y, next.y), h: Math.max(w.h, next.h), w: next.x + next.w - w.x };
        i++;
      }
      if (!/^\d{1,5}([.,]\d{1,2})?$/.test(w.t)) continue;
      const [x, y] = place(p, w.x + w.w / 2, w.y + w.h / 2);
      const [x2, y2] = place(p, w.x + w.w / 2, w.y + w.h);
      const sign = { t: w.t.replace(',', '.'), x, y, h: Math.hypot(x2 - x, y2 - y) * 2, up: p.turn % 180 !== 0 };
      if (!out.some(o => o.t === sign.t && Math.hypot(o.x - x, o.y - y) < sign.h * 1.5)) out.push(sign);
    }
  }
  return out;
}

const mean = (list: number[]): number => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

export function sizesOf(rooms: number[][], signs: Sign[], rough: number): Sizes | null {
  const votes: Vote[] = [];
  signs.forEach((s, sign) => {
    const room = rooms.findIndex(at => insideRoom(at, s.x, s.y));
    if (room < 0) return;
    const at = rooms[room];
    const v = Number(s.t);
    const [whole, cents] = s.t.split('.');
    if (cents && !s.up && v >= AREA_LOW && v <= AREA_HIGH) votes.push({ sign, room, mm: Math.sqrt((v * 1e6) / roomArea(at, 1000)), area: v });
    const size = cents ? (cents.length === 2 ? v * 1000 : 0) : whole.length >= 3 ? v : 0;
    if (size < SIDE_LOW || size > SIDE_HIGH) return;
    const edges = edgesOf(at);
    edges.forEach((e, i) => {
      if (Math.abs(s.up ? e.uy : e.ux) < 0.9) return;
      const t = (s.x - e.x) * e.ux + (s.y - e.y) * e.uy;
      if (t > 0 && t < e.len) votes.push({ sign, room, mm: size / e.len, side: { i, size } });
    });
  });
  const fit = votes.filter(v => v.mm < rough * SPREAD && v.mm > rough / SPREAD);
  const held = (mm: number, near: number): Vote[] => {
    const best = new Map<number, Vote>();
    for (const v of fit) {
      const off = Math.abs(Math.log(v.mm / mm));
      const was = best.get(v.sign);
      if (off < near && (!was || off < Math.abs(Math.log(was.mm / mm)))) best.set(v.sign, v);
    }
    return [...best.values()];
  };
  const weigh = (list: Vote[]): number => {
    const seen = new Set<string>();
    return list.reduce((n, v) => {
      const key = v.room + (v.area === undefined ? ':' + v.side?.size : ':a');
      if (seen.has(key)) return n;
      seen.add(key);
      return n + (v.area === undefined ? 1 : AREA_WEIGHT);
    }, 0);
  };
  let top: { fits: number; list: Vote[] } = { fits: -Infinity, list: [] };
  for (const v of fit) {
    const list = held(v.mm, NEAR);
    const score = weigh(list);
    const fits = score - Math.abs(Math.log(v.mm / rough)) * FAR_COST;
    if (score >= ENOUGH && fits > top.fits) top = { fits, list };
  }
  if (!top.list.length) return null;
  const mm = mean(top.list.flatMap(v => (v.area === undefined ? [v.mm] : [v.mm, v.mm])));
  const near = held(mm, SURE);
  const walls = new Set(near.filter(v => v.side).map(v => v.sign));
  const areas = rooms.map((at, room) => {
    const own = votes.filter(v => v.room === room && v.area !== undefined && !walls.has(v.sign)).map(v => v.area as number);
    const real = roomArea(at, mm);
    return own.sort((a, b) => Math.abs(Math.log(a / real)) - Math.abs(Math.log(b / real)))[0];
  });
  const sides = rooms.map((at, room) => {
    const sz = Array<number>(at.length / 2).fill(0);
    for (const v of near) if (v.room === room && v.side) sz[v.side.i] = v.side.size;
    return sz;
  });
  return { mm, n: top.list.length, areas, sides };
}

export const areaOff = (at: number[], mm: number, area: number): number => Math.abs(roomArea(at, mm) / area - 1);
