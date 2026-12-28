import type { PlanPass } from './planlabels';
import { boxOf, edgesOf, insideRoom, roomArea } from './roomplan';

export interface Sign {
  t: string;
  x: number;
  y: number;
  h: number;
  up: boolean;
  by?: string;
  sq?: boolean;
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
  pair?: boolean;
  out?: number;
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
const MISS_COST = 1.5;
const GAP = 1.2;
const PAIR_OFF = 0.12;
const AREA_WHOLE = 8;

type Word = PlanPass['lines'][number][number];

const PAIR = /^(\d)(?:[.,]?(\d{1,2}))?[мm]?[xх×*](\d)(?:[.,]?(\d{1,2}))?[мm]?$/i;
const STUCK = /^(\d)[.,](\d)(\d)[.,](\d)$/;
const SQUARE = /^[мm][2²?°*]$/i;
const METRES = /^[мm][.,]?$/i;

const joined = (list: Word[]): Word => {
  const [first, last] = [list[0], list[list.length - 1]];
  const y = Math.min(...list.map(w => w.y));
  return { t: list.map(w => w.t).join(''), x: first.x, y, w: last.x + last.w - first.x, h: Math.max(...list.map(w => w.y + w.h)) - y };
};

const pairOf = (t: string): [string, string] | null => {
  const m = PAIR.exec(t);
  if (m) return [m[1] + '.' + (m[2] ?? '0'), m[3] + '.' + (m[4] ?? '0')];
  const s = STUCK.exec(t);
  return s && [s[1] + '.' + s[2], s[3] + '.' + s[4]];
};

export function signsOf(passes: PlanPass[], place: (p: PlanPass, x: number, y: number) => [number, number]): Sign[] {
  const out: Sign[] = [];
  for (const p of passes) for (const line of p.lines) {
    const next = (i: number): Word | undefined => {
      const [w, n] = [line[i], line[i + 1]];
      return n && n.x - w.x - w.w < w.h * GAP ? n : undefined;
    };
    const add = (w: Word, t: string, more: Pick<Sign, 'by' | 'sq'> = {}): void => {
      const [x, y] = place(p, w.x + w.w / 2, w.y + w.h / 2);
      const [x2, y2] = place(p, w.x + w.w / 2, w.y + w.h);
      const sign: Sign = { t, x, y, h: Math.hypot(x2 - x, y2 - y) * 2, up: p.turn % 180 !== 0, ...more };
      if (!out.some(o => o.t === t && o.by === sign.by && Math.hypot(o.x - x, o.y - y) < sign.h * 1.5)) out.push(sign);
    };
    for (let i = 0; i < line.length; i++) {
      const run = [line[i]];
      while (run.length < 4 && next(i + run.length - 1)) run.push(line[i + run.length]);
      const n = [1, 2, 3, 4].find(k => k <= run.length && pairOf(joined(run.slice(0, k)).t));
      if (n) {
        const w = joined(run.slice(0, n));
        const [a, b] = pairOf(w.t) as [string, string];
        add(w, a, { by: b });
        i += n - 1;
        continue;
      }
      if (SQUARE.test(line[i].t)) continue;
      const clean = (w: Word | undefined): string => w?.t.replace(/[^\d.,]/g, ' ').trim() ?? '';
      let w = line[i];
      let t = clean(w);
      let after = next(i);
      const glued = /^\D{0,2}(\d{1,3}(?:[.,]\d{1,2})?)[мm]([2²?]?)$/i.exec(w.t);
      if (glued) t = glued[1];
      else if ((/^\d{1,2}$/.test(t) && /^\d{3}$/.test(clean(after))) || (/^\d{1,2}[.,]$/.test(t) && /^\d{1,2}$/.test(clean(after)))) {
        t += clean(after);
        w = joined([w, after as Word]);
        i++;
        after = next(i);
      }
      t = t.replace(/^(\d{1,3}[.,]\d\d)2$/, '$1');
      if (!/^\d{1,5}([.,]\d{1,2})?$/.test(t)) continue;
      const square = Boolean(glued?.[2]) || (after !== undefined && SQUARE.test(after.t));
      const metres = !square && (Boolean(glued) || (after !== undefined && METRES.test(after.t)));
      t = t.replace(',', '.');
      if (metres && /^\d{1,2}\.\d$/.test(t)) t += '0';
      add(w, t, square ? { sq: true } : {});
    }
  }
  return out;
}

const mean = (list: number[]): number => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

export function sizesOf(rooms: number[][], signs: Sign[], rough: number): Sizes | null {
  const votes: Vote[] = [];
  const lines = [0, 1].map(i => rooms.flatMap(at => edgesOf(at).filter(e => Math.abs(i ? e.ux : e.uy) > 0.98).map(e => (i ? e.y + (e.uy * e.len) / 2 : e.x + (e.ux * e.len) / 2))));
  signs.forEach((s, sign) => {
    const room = rooms.findIndex(at => insideRoom(at, s.x, s.y));
    const v = Number(s.t);
    const [whole, cents] = s.t.split('.');
    if (s.by) {
      if (room < 0) return;
      const [l, t, r, b] = boxOf(rooms[room]);
      const [w, h, a, c] = [r - l, b - t, v * 1000, Number(s.by) * 1000];
      for (const [x, y] of [[a, c], [c, a]]) if (Math.abs(Math.log(x / w / (y / h))) < PAIR_OFF) votes.push({ sign, room, mm: Math.sqrt((x * y) / (w * h)), pair: true });
      return;
    }
    const long = !cents && whole.length >= 3 && v >= SIDE_LOW && v <= SIDE_HIGH ? v : 0;
    if (long) {
      const [at, near] = [s.up ? s.y : s.x, Math.max(s.h, 3)];
      const all = lines[s.up ? 1 : 0];
      all.forEach((p, i) => all.slice(i + 1).forEach(q => {
        const len = Math.abs(p - q);
        if (len > near && Math.abs((p + q) / 2 - at) < near) votes.push({ sign, room: -1, mm: long / len, out: long });
      }));
    }
    if (room < 0) return;
    const at = rooms[room];
    if (s.sq && !cents && v >= AREA_WHOLE && v <= AREA_HIGH) votes.push({ sign, room, mm: Math.sqrt((v * 1e6) / roomArea(at, 1000)), pair: true });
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
    const best = new Map<number, { v: Vote; far: number }>();
    for (const v of fit) {
      const off = Math.abs(Math.log(v.mm / mm));
      const far = v.out ? off + near : off;
      if (off < near && far < (best.get(v.sign)?.far ?? Infinity)) best.set(v.sign, { v, far });
    }
    return [...best.values()].map(q => q.v);
  };
  const weigh = (list: Vote[]): number => {
    const seen = new Set<string>();
    return list.reduce((n, v) => {
      const big = v.area !== undefined || v.pair;
      const key = v.room + ':' + (big ? 'a' : v.side?.size ?? v.out);
      if (seen.has(key)) return n;
      seen.add(key);
      return n + (big ? AREA_WEIGHT : 1);
    }, 0);
  };
  const single = new Map<number, number[]>();
  for (const v of fit) if (v.area !== undefined && /\.\d$/.test(signs[v.sign].t)) single.set(v.room, [...(single.get(v.room) ?? []), v.mm]);
  const missed = (mm: number): number => [...single.values()].filter(list => list.every(q => Math.abs(Math.log(q / mm)) > SURE)).length;
  let top: { fits: number; list: Vote[] } = { fits: -Infinity, list: [] };
  for (const v of fit) {
    const list = held(v.mm, NEAR);
    const score = weigh(list);
    const fits = score - Math.abs(Math.log(v.mm / rough)) * FAR_COST - missed(v.mm) * MISS_COST;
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
