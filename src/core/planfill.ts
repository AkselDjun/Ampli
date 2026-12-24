import type { Line } from './types';
import type { PlanLevel, PlanMark, PlanPoint, PlanRoom, SitePlan } from './planpoints';
import { PLAN_LAMPS, PLAN_LINE_POINTS, PLAN_POINTS, PLAN_T_MAX } from './planpoints';
import type { Edge } from './roomplan';
import { edgesOf, insideRoom, isPlainName, mainRect, roomArea, roomGaps, wallReach } from './roomplan';
import type { RoomKind } from './roomkinds';
import { KIND_RULES, kindOf, plainText } from './roomkinds';
import { unitMm } from './planscale';
import { nid } from './ids';
import { pn } from './format';

export interface FillMiss {
  room: string;
  what: 'name' | 'door' | 'light' | 'socket';
}

export interface Filled {
  plan: SitePlan;
  n: number;
  rooms: number;
  miss: FillMiss[];
  wet: string[];
  full: boolean;
}

interface Rule {
  s: number;
  max?: number;
  n?: number;
  h?: number;
  out?: true;
}

const PER_SOCKET_M = 5;
const WORK_H = 1100;
const BATH_H = 1000;
const INSET = 50;
const CORNER = 200;
const DOOR_SIDE = 150;
const NEAR = 250;
const LONG = 2.2;
const WALL = 120;
const SAME = 400;
const POWER_MAX = 4;
const POSTS_MAX = 20;

const RULES: Partial<Record<RoomKind, Rule>> = {
  kl: { s: 4, max: 6, n: 2 },
  living: { s: 3, max: 6, n: 2 },
  room: { s: 3, max: 6, n: 2 },
  bedroom: { s: 3, max: 5, n: 2 },
  child: { s: 3, max: 5, n: 2 },
  study: { s: 3, max: 5, n: 2 },
  dining: { s: 2, max: 3, n: 2 },
  kitchen: { s: 2, n: 2, h: WORK_H },
  bath: { s: 1, h: BATH_H, out: true },
  toilet: { s: 0, out: true },
  wc: { s: 0, out: true },
  laundry: { s: 2, h: BATH_H, out: true },
  wardrobe: { s: 0, out: true },
  storage: { s: 0, out: true },
  balcony: { s: 1, out: true },
  hall: { s: 1 },
  stairs: { s: 0 },
  sauna: { s: 0, out: true },
  pool: { s: 0, out: true }
};
const PLAIN: Rule = { s: 2 };
const ruleOf = (r: PlanRoom): Rule => RULES[kindOf(r.name) as RoomKind] ?? PLAIN;

const WET: readonly RoomKind[] = ['bath', 'toilet', 'wc', 'laundry', 'sauna', 'pool'];
const WASH: readonly RoomKind[] = ['bath', 'toilet', 'wc'];
const APART: readonly RoomKind[] = ['kitchen', 'kl', 'boiler', 'garage', 'workshop', 'terrace', 'balcony'];
const KINDS = KIND_RULES.map(([k, , rx]): [RoomKind, RegExp] => [k, new RegExp(rx)]);

const HOMES: [RegExp, readonly RoomKind[]][] = [
  [/варочн|духов|посудомо|электроплит|индукц|вытяжк|холодильн|свч|микроволн/, ['kitchen', 'kl']],
  [/стиральн|сушильн|водонагрев|бойлер/, ['laundry', 'bath', 'toilet', 'wc']],
  [/кондицион|сплит/, ['living', 'kl', 'bedroom', 'room']],
  [/кот[её]л/, ['boiler', 'hall']]
];

const HEIGHTS: [RegExp, number][] = [[/вытяжк/, 2000], [/кондицион|сплит/, 2200], [/водонагрев|бойлер/, 1500], [/т[её]плый пол/, 900], [/свч|микроволн/, WORK_H]];

const heightOf = (name: string): { h?: number } => {
  const h = HEIGHTS.find(([rx]) => rx.test(plainText(name)))?.[1];
  return h ? { h } : {};
};

const kindsIn = (text: string): RoomKind[] => KINDS.filter(([, rx]) => rx.test(text)).map(([k]) => k);
const namesOf = (l: Line): string => plainText([l.name, ...l.apps.map(a => a.name)].join(', '));

const near = (a: RoomKind, b: RoomKind): boolean =>
  a === b || (a === 'kl' && (b === 'kitchen' || b === 'living')) || (b === 'kl' && (a === 'kitchen' || a === 'living')) || (WASH.includes(a) && WASH.includes(b));

export function fitScore(l: Line, room: string, kind: RoomKind): number {
  const name = plainText(room.trim());
  const zone = plainText((l.zone ?? '').trim());
  const text = namesOf(l);
  if (zone === name) return 5;
  if (new RegExp('(?<![а-яa-z0-9])' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?!\\s*\\d|[а-яa-z0-9])').test(text)) return 4;
  const said = kindsIn(text);
  const at = kindsIn(zone);
  if (said.includes(kind) || at.includes(kind)) return 3;
  if ([...said, ...at].some(k => near(k, kind))) return 2;
  const home = HOMES.find(([rx]) => rx.test(text));
  if (home && l.type === 'power') return home[1].includes(kind) ? 1.5 - home[1].indexOf(kind) / 10 : 0;
  if (l.type === 'light' && !l.out && at.includes('room')) return 1;
  if (l.out || l.wet || [...said, ...at].some(k => k !== 'room')) return 0;
  return l.type === 'light' || (l.type === 'socket' && !WET.includes(kind) && !APART.includes(kind)) ? 1 : 0;
}

type Free = { e: Edge; a: number; b: number };

const spot = (e: Edge, along: number, off: number): [number, number] => (e.v ? [e.c - e.out * off, along] : [along, e.c - e.out * off]);

function freeWalls(lv: PlanLevel, r: PlanRoom, mm: number, taken: [number, number][]): Free[] {
  const gaps = roomGaps(lv, r);
  const reach = wallReach(lv);
  const pad = DOOR_SIDE / mm;
  return edgesOf(r.at).flatMap(e => {
    const cuts = [
      ...gaps.filter(g => !!g.v === e.v && ((g.v ? g.x : g.y) - e.c) * e.out >= -0.5 && ((g.v ? g.x : g.y) - e.c) * e.out <= reach).map(g => ({ at: g.v ? g.y : g.x, half: g.w / 2 + pad })),
      ...taken.filter(([x, y]) => Math.abs((e.v ? x : y) - e.c) <= NEAR / mm).map(([x, y]) => ({ at: e.v ? y : x, half: NEAR / mm }))
    ].sort((p, q) => p.at - q.at);
    const out: Free[] = [];
    let from = e.a + CORNER / mm;
    for (const c of [...cuts, { at: e.b - CORNER / mm, half: 0 }]) {
      if (c.at - c.half > from) out.push({ e, a: from, b: c.at - c.half });
      from = Math.max(from, c.at + c.half);
    }
    return out;
  });
}

function spread(walls: Free[], n: number, mm: number): [number, number][] {
  const got = walls.map(() => 0);
  for (let k = 0; k < n; k++) {
    const share = walls.map((w, i) => (w.b - w.a) / (got[i] + 1));
    const best = share.indexOf(Math.max(...share));
    if (best < 0 || (share[best] * mm < NEAR && got[best])) break;
    got[best]++;
  }
  return walls.flatMap((w, i) => Array.from({ length: got[i] }, (_x, k) => spot(w.e, w.a + ((w.b - w.a) * (k + 0.5)) / got[i], INSET / mm)));
}

interface Door {
  e: Edge;
  at: number;
  w: number;
  to?: PlanRoom;
  back?: Edge;
}

function doorsOf(lv: PlanLevel, r: PlanRoom): Door[] {
  const reach = wallReach(lv);
  const on = (q: PlanRoom, v: boolean, x: number, y: number): Edge | undefined => edgesOf(q.at).find(e => {
    const [along, off] = v ? [y, x] : [x, y];
    return e.v === v && along > e.a && along < e.b && Math.abs(off - e.c) <= reach;
  });
  return roomGaps(lv, r).filter(g => g.k === 'door').flatMap(g => {
    const e = on(r, !!g.v, g.x, g.y);
    if (!e) return [];
    const to = (lv.rooms ?? []).find(q => q.id !== r.id && on(q, !!g.v, g.x, g.y)?.out === -e.out);
    return [{ e, at: g.v ? g.y : g.x, w: g.w, ...(to ? { to, back: on(to, !!g.v, g.x, g.y) } : {}) }];
  });
}

function switchAt(lv: PlanLevel, r: PlanRoom, kind: RoomKind, out: boolean, mm: number): [number, number] | null {
  const rank = (d: Door): number => {
    const k = d.to ? kindOf(d.to.name) : null;
    if (kind === 'hall') return k === null ? 0 : 1;
    return k === 'hall' ? 0 : k === null ? 2 : k === 'balcony' || k === 'terrace' ? 3 : 1;
  };
  const d = doorsOf(lv, r).sort((a, b) => rank(a) - rank(b))[0];
  if (!d) return null;
  const side = out && d.back ? d.back : d.e;
  const step = d.w / 2 + DOOR_SIDE / mm;
  const room = [side.b - d.at - step, d.at - step - side.a];
  const along = room[0] < CORNER / mm / 2 && room[1] > room[0] ? d.at - step : d.at + step;
  return out && !d.back ? spot(side, along, -(WALL + INSET) / mm) : spot(side, along, INSET / mm);
}

export function fillPlan(plan: SitePlan, i: number, lines: Line[]): Filled {
  const lv = plan.levels[i];
  const mm = unitMm(lv);
  const rooms = lv?.rooms ?? [];
  const none: Filled = { plan, n: 0, rooms: 0, miss: [], wet: [], full: false };
  if (!mm || !rooms.length) return none;
  const own = lines.filter(l => !l.feed);
  const kinds = new Map(rooms.map(r => [r.id, kindOf(r.name)]));
  const known = rooms.filter(r => !isPlainName(r.name));
  const count = new Map<string, number>();
  plan.levels.forEach(q => q.pts.forEach(p => count.set(p.line, (count.get(p.line) ?? 0) + 1)));
  const placed = new Set(count.keys());
  const pts: PlanPoint[] = [...lv.pts];
  const miss: FillMiss[] = rooms.filter(r => isPlainName(r.name)).map(r => ({ room: r.name.trim() || 'Без названия', what: 'name' }));
  const touched = new Set<string>();
  const wet: string[] = [];
  let full = false;
  const score = (l: Line, r: PlanRoom): number => fitScore(l, r.name, kinds.get(r.id) as RoomKind);
  const best = (type: Line['type'], r: PlanRoom): Line[] => {
    const all = own.filter(l => l.type === type).map(l => ({ l, s: score(l, r) }));
    const top = Math.max(0, ...all.map(x => x.s));
    return top ? all.filter(x => x.s === top).map(x => x.l) : [];
  };
  const put = (r: PlanRoom, k: PlanMark, line: Line, [x, y]: [number, number], more: Partial<PlanPoint> = {}): void => {
    if (pts.length >= PLAN_POINTS || (count.get(line.id) ?? 0) >= PLAN_LINE_POINTS) {
      full = true;
      return;
    }
    const { n, t, ...rest } = more;
    pts.push({ id: nid(), k, line: line.id, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, ...rest, ...(n && n > 1 ? { n } : {}), ...(t ? { t: t.slice(0, PLAN_T_MAX) } : {}) });
    count.set(line.id, (count.get(line.id) ?? 0) + 1);
    touched.add(r.id);
  };
  const lamps = (l: Line, r: PlanRoom): number => {
    const kind = kinds.get(r.id) as RoomKind;
    const named = l.apps.filter(a => kindsIn(plainText(a.name)).includes(kind));
    const alone = known.filter(q => best('light', q).includes(l)).length === 1;
    const from = named.length ? named : alone ? l.apps : [];
    return Math.min(PLAN_LAMPS, Math.max(1, Math.round(from.reduce((s, a) => s + pn(a.n, 1), 0))));
  };
  const powerHome = new Map<string, { line: Line; name: string }[]>();
  own.filter(l => l.type === 'power' && !placed.has(l.id)).forEach(line => line.apps.filter(a => a.name.trim()).slice(0, POWER_MAX).forEach(a => {
    const named = known.filter(r => kindsIn(plainText(a.name)).includes(kinds.get(r.id) as RoomKind));
    const top = (named.length ? named : known).map(r => ({ r, s: score(line, r) })).sort((x, y) => y.s - x.s)[0];
    if (top?.s) powerHome.set(top.r.id, [...(powerHome.get(top.r.id) ?? []), { line, name: a.name.trim() }]);
  }));

  const inside = (r: PlanRoom, marks: readonly PlanMark[]): PlanPoint[] => pts.filter(p => marks.includes(p.k) && insideRoom(r.at, p.x, p.y));
  const doors = new Map(known.map(r => [r.id, switchAt(lv, r, kinds.get(r.id) as RoomKind, !!ruleOf(r).out, mm)]));
  const close = (p: PlanPoint, at: [number, number] | null | undefined): boolean => !!at && Math.hypot(p.x - at[0], p.y - at[1]) * mm <= SAME;
  const switched = (r: PlanRoom): boolean =>
    lv.pts.some(p => p.k === 'w' && close(p, doors.get(r.id))) ||
    lv.pts.some(p => p.k === 'w' && insideRoom(r.at, p.x, p.y) && !known.some(q => q.id !== r.id && close(p, doors.get(q.id))));

  for (const r of known) {
    const light = best('light', r)[0];
    if (!light) {
      miss.push({ room: r.name, what: 'light' });
      continue;
    }
    if (!inside(r, ['l']).length) {
      const [x1, y1, x2, y2] = mainRect(r.at);
      const [w, h] = [x2 - x1, y2 - y1];
      const n = lamps(light, r);
      const two = Math.max(w, h) > Math.min(w, h) * LONG;
      for (const q of two ? [0.25, 0.75] : [0.5]) put(r, 'l', light, w >= h ? [x1 + w * q, y1 + h / 2] : [x1 + w / 2, y1 + h * q], { n: two ? Math.ceil(n / 2) : n });
    }
    if (switched(r)) continue;
    const at = doors.get(r.id);
    if (at) put(r, 'w', light, at);
    else miss.push({ room: r.name, what: 'door' });
  }

  for (const r of known) {
    const kind = kinds.get(r.id) as RoomKind;
    const rule = ruleOf(r);
    const sockets = best('socket', r);
    const power = powerHome.get(r.id) ?? [];
    const fresh = !inside(r, ['s']).length;
    if (rule.s && fresh && !sockets.length) miss.push({ room: r.name, what: 'socket' });
    const gang = rule.n ?? 1;
    const posts = sockets.length ? Math.round(pn(sockets[0].sockets, 0)) : 0;
    const said = posts > 0 && known.filter(q => best('socket', q).includes(sockets[0])).length === 1 ? Math.min(posts, POSTS_MAX) : 0;
    const wants = !fresh || !rule.s || !sockets.length ? 0 : said ? Math.ceil(said / gang) : Math.max(rule.s, Math.min(rule.max ?? rule.s, Math.round(roomArea(r.at, mm) / PER_SOCKET_M)));
    const gangAt = (k: number): number => (said ? Math.min(gang, said - k * gang) : gang);
    const walls = freeWalls(lv, r, mm, inside(r, ['s', 'w', 'o']).map(p => [p.x, p.y]));
    if (!walls.length) continue;
    const kitchen = kind === 'kitchen';
    const extra = kitchen && fresh ? sockets.slice(1).flatMap(q => q.apps.filter(a => a.name.trim()).slice(0, POWER_MAX).map(a => ({ line: q, name: a.name.trim() }))) : [];
    const row = spread(kitchen ? [walls.reduce((p, q) => (q.b - q.a > p.b - p.a ? q : p))] : walls, wants + power.length + extra.length, mm);
    const work = new Set(Array.from({ length: wants }, (_x, k) => (kitchen ? Math.floor(((k + 0.5) * row.length) / wants) : k)));
    const rest = [...power.map(q => ({ ...q, k: 'o' as const })), ...extra.map(q => ({ ...q, k: 's' as const }))];
    let k = 0;
    row.forEach((at, j) => {
      if (work.has(j)) {
        put(r, 's', sockets[kitchen ? 0 : k % sockets.length], at, { n: gangAt(k), ...(rule.h ? { h: rule.h } : {}) });
        k++;
        return;
      }
      const q = rest.shift();
      if (q) put(r, q.k, q.line, at, { t: q.name, ...heightOf(q.name) });
    });
    if (WET.includes(kind) && row.length) wet.push(r.name);
  }
  const n = pts.length - lv.pts.length;
  return { plan: n ? { ...plan, levels: plan.levels.map((q, k) => (k === i ? { ...q, pts } : q)) } : plan, n, rooms: touched.size, miss, wet, full };
}

export const canFill = (lv: PlanLevel): boolean => !!unitMm(lv) && !!lv.rooms?.some(r => !isPlainName(r.name));
