import type { Line } from './types';
import type { PlanGap, PlanLevel, PlanMark, PlanPoint, PlanRoom, SitePlan } from './planpoints';
import { PLAN_GRID, PLAN_LAMPS, PLAN_LINE_POINTS, PLAN_POINTS, PLAN_T_MAX } from './planpoints';
import type { Edge } from './roomplan';
import { alongOf, edgesOf, facing, holdsGap, insideRoom, isPlainName, mainBox, offOf, offWallOf, roomArea, roomGaps, spotOn, wallReach } from './roomplan';
import type { RoomKind } from './roomkinds';
import { KIND_RULES, isLivingKind, kindOf, plainText } from './roomkinds';
import { unitMm } from './planscale';
import { nid } from './ids';
import { pn } from './format';

export interface FillMiss {
  room: string;
  what: 'name' | 'door' | 'light' | 'socket' | 'wall' | 'place';
  n?: number;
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
const FRAME = 80;
const LONG = 2.2;
const WALL = 120;
const SAME = 400;
const IN_WALL = 150;
const WORK_POSTS = 4;
const BY_NAME = 4;
const UNDER_CEIL = 100;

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
  toilet: { s: 0, h: BATH_H, out: true },
  wc: { s: 0, h: BATH_H, out: true },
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
const APART: readonly RoomKind[] = ['kitchen', 'boiler', 'garage', 'workshop', 'terrace', 'balcony'];
const KINDS = KIND_RULES.map(([k, , rx]): [RoomKind, RegExp] => [k, new RegExp(rx)]);

const COOKING = /(?<![а-яё])варочн|духов|посудомо|электроплит|индукц|вытяжк|холодильн|свч|микроволн/;
const HOMES: [RegExp, readonly RoomKind[]][] = [
  [COOKING, ['kitchen', 'kl']],
  [/стиральн|сушильн|водонагрев|бойлер/, ['laundry', 'bath', 'toilet', 'wc']],
  [/кондицион|сплит/, ['living', 'kl', 'bedroom', 'room']],
  [/кот[её]л/, ['boiler', 'hall']]
];

const HEIGHTS: [RegExp, number][] = [[/вытяжк/, 2000], [/кондицион|сплит/, 2200], [/водонагрев|бойлер/, 1500], [/т[её]плый пол/, 900], [/свч|микроволн/, WORK_H]];

const heightOf = (name: string, ceil: number): { h?: number } => {
  const h = HEIGHTS.find(([rx]) => rx.test(plainText(name)))?.[1];
  return h ? { h: Math.min(h, ceil - UNDER_CEIL) } : {};
};

const kindsIn = (text: string): RoomKind[] => KINDS.filter(([, rx]) => rx.test(text)).map(([k]) => k);
const namesOf = (l: Line): string => plainText([l.name, ...l.apps.map(a => a.name)].join(', '));
const homeOf = (text: string): readonly RoomKind[] | undefined => HOMES.find(([rx]) => rx.test(text))?.[1];
const isDevice = (l: Line): boolean => !!homeOf(plainText(l.name));
const isSockets = (l: Line): boolean => /розетк/.test(plainText(l.name));
const amount = (v: unknown): number => Math.max(1, Math.round(pn(v as string, 1)));
const posts = (l: Line): number => Math.max(0, Math.round(pn(l.sockets, 0)));

function cooks(l: Line): boolean {
  const name = kindsIn(plainText(l.name));
  const own = name.length ? name : kindsIn(plainText(l.zone ?? ''));
  return own.includes('kitchen') || own.includes('kl') || COOKING.test(plainText(l.name));
}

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
  const home = homeOf(l.type === 'power' ? text : l.type === 'socket' ? plainText(l.name) : '');
  if (home) return home.includes(kind) ? 1.5 - home.indexOf(kind) / 10 : 0;
  if (l.type === 'light' && !l.out && at.includes('room')) return 1;
  if (l.out || l.wet || [...said, ...at].some(k => k !== 'room')) return 0;
  return l.type === 'light' || (l.type === 'socket' && !WET.includes(kind) && !APART.includes(kind)) ? 1 : 0;
}

type Free = { e: Edge; a: number; b: number };

function freeWalls(lv: PlanLevel, r: PlanRoom, mm: number, taken: [number, number][]): Free[] {
  const gaps = roomGaps(lv, r);
  const reach = wallReach(lv);
  const pad = DOOR_SIDE / mm;
  return edgesOf(r.at).flatMap(e => {
    const cuts = [
      ...gaps.filter(g => holdsGap(e, g, -0.5, reach)).map(g => ({ at: alongOf(e, g.x, g.y), half: g.w / 2 + pad })),
      ...taken.filter(([x, y]) => Math.abs(offOf(e, x, y)) <= NEAR / mm).map(([x, y]) => ({ at: alongOf(e, x, y), half: NEAR / mm }))
    ].sort((p, q) => p.at - q.at);
    const out: Free[] = [];
    let from = CORNER / mm;
    for (const c of [...cuts, { at: e.len - CORNER / mm, half: 0 }]) {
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
  return walls.flatMap((w, i) => Array.from({ length: got[i] }, (_x, k) => spotOn(w.e, w.a + ((w.b - w.a) * (k + 0.5)) / got[i], -INSET / mm)));
}

interface Door {
  e: Edge;
  x: number;
  y: number;
  w: number;
  to?: PlanRoom;
  back?: Edge;
}

function doorsOf(lv: PlanLevel, r: PlanRoom): Door[] {
  const reach = wallReach(lv);
  const on = (q: PlanRoom, g: PlanGap): Edge | undefined => edgesOf(q.at).find(e => holdsGap(e, g, -reach, reach));
  return roomGaps(lv, r).filter(g => g.k === 'door').flatMap(g => {
    const e = on(r, g);
    if (!e) return [];
    const to = (lv.rooms ?? []).find(q => {
      const back = q.id === r.id ? undefined : on(q, g);
      return !!back && facing(back, e) < -0.9;
    });
    return [{ e, x: g.x, y: g.y, w: g.w, ...(to ? { to, back: on(to, g) } : {}) }];
  });
}

function switchAt(lv: PlanLevel, r: PlanRoom, kind: RoomKind, out: boolean, mm: number, nth = 0): [number, number] | null {
  const rank = (d: Door): number => {
    const k = d.to ? kindOf(d.to.name) : null;
    if (kind === 'hall') return k === null ? 0 : 1;
    return k === 'hall' ? 0 : k === null ? 2 : k === 'balcony' || k === 'terrace' ? 3 : 1;
  };
  const d = doorsOf(lv, r).sort((a, b) => rank(a) - rank(b))[0];
  if (!d) return null;
  const side = out && d.back ? d.back : d.e;
  const step = d.w / 2 + DOOR_SIDE / mm;
  const at = alongOf(side, d.x, d.y);
  const room = [side.len - at - step, at - step];
  const away = step + (nth * FRAME) / mm;
  const along = room[0] < CORNER / mm / 2 && room[1] > room[0] ? at - away : at + away;
  const beyond = spotOn(side, along, (WALL + INSET) / mm);
  const fits = beyond[0] >= 0 && beyond[1] >= 0 && beyond[0] <= PLAN_GRID && beyond[1] <= PLAN_GRID * lv.ratio;
  return out && !d.back && fits ? beyond : spotOn(side, along, -INSET / mm);
}

interface Site {
  r: PlanRoom;
  lv: number;
  kind: RoomKind;
  rule: Rule;
  area: number;
}

interface Frame {
  line: Line;
  k: 's' | 'o';
  n?: number;
  h?: number;
  t?: string;
}

function deal(n: number, weights: number[], base: number[] = weights.map(() => 0)): number[] {
  const got = [...base];
  for (let left = weights.length ? n : 0; left > 0; left--) {
    const share = weights.map((w, i) => w / (got[i] + 1));
    got[share.indexOf(Math.max(...share))]++;
  }
  return got;
}

const framesOf = (s: Site): number => Math.max(s.rule.s, Math.min(s.rule.max ?? s.rule.s, Math.round(s.area / PER_SOCKET_M)), 1);

const pack = (line: Line, n: number, gang: number, h?: number): Frame[] =>
  Array.from({ length: Math.ceil(n / gang) }, (_x, k): Frame => ({ line, k: 's', n: Math.min(gang, n - k * gang), ...(h ? { h } : {}) }));

const devices = (line: Line): string[] => line.apps.flatMap(a => Array.from({ length: Math.min(PLAN_LINE_POINTS, amount(a.n)) }, () => a.name.trim() || line.name.trim()));

const saidIn = (name: string): RoomKind[] => {
  const text = plainText(name);
  const kinds = kindsIn(text);
  return kinds.length || !/кроват/.test(text) ? kinds : ['bedroom'];
};

function sitesFor(name: string, at: Site[]): Site[] {
  const kinds = saidIn(name);
  const exact = at.filter(s => kinds.includes(s.kind) || (kinds.includes('room') && isLivingKind(s.kind)));
  return exact.length ? exact : at.filter(s => kinds.some(k => near(k, s.kind)));
}

function lampsIn(l: Line, at: Site[]): { got: number[]; lost: string[] } | null {
  if (!l.apps.length) return null;
  const got = at.map(() => 0);
  const lost: string[] = [];
  let pool = 0;
  l.apps.forEach(a => {
    const own = sitesFor(a.name, at).map(s => at.indexOf(s));
    if (own.length) deal(amount(a.n), own.map(i => at[i].area), own.map(i => got[i])).forEach((n, k) => { got[own[k]] = n; });
    else if (saidIn(a.name).length) lost.push(...Array.from({ length: Math.min(PLAN_LAMPS, amount(a.n)) }, () => a.name.trim()));
    else pool += amount(a.n);
  });
  at.forEach((_s, i) => {
    if (got[i]) return;
    got[i] = 1;
    pool--;
  });
  return { got: deal(pool, at.map(s => s.area), got), lost };
}

const onSheet = (v: number, max: number): number => Math.round(Math.min(max, Math.max(0, v)) * 10) / 10;

function ownPoints(plan: SitePlan, lines: Line[]): SitePlan {
  const ids = new Set(lines.map(l => l.id));
  return plan.levels.every(q => q.pts.every(p => ids.has(p.line))) ? plan : { ...plan, levels: plan.levels.map(q => ({ ...q, pts: q.pts.filter(p => ids.has(p.line)) })) };
}

export function fillPlan(drawn: SitePlan, i: number, lines: Line[]): Filled {
  const plan = ownPoints(drawn, lines);
  const lv = plan.levels[i];
  const mm = unitMm(lv);
  const rooms = lv?.rooms ?? [];
  if (!mm || !rooms.length) return { plan, n: 0, rooms: 0, miss: [], wet: [], full: false };
  const own = lines.filter(l => !l.feed);
  const sites = plan.levels.flatMap((q, k) => (unitMm(q) ? (q.rooms ?? []).filter(r => !isPlainName(r.name)).map((r): Site => ({ r, lv: k, kind: kindOf(r.name), rule: ruleOf(r), area: roomArea(r.at, unitMm(q)) })) : []));
  const here = sites.filter(s => s.lv === i);
  const count = new Map<string, number>();
  plan.levels.forEach(q => q.pts.forEach(p => count.set(p.line, (count.get(p.line) ?? 0) + 1)));
  const pts: PlanPoint[] = [...lv.pts];
  const miss: FillMiss[] = rooms.filter(r => isPlainName(r.name)).map(r => ({ room: r.name.trim() || 'Без названия', what: 'name' }));
  const touched = new Set<string>();
  const wet = new Set<string>();
  let full = false;

  const away = new Set(lines.filter(l => l.feed?.away).map(l => l.id));
  const apart = (l: Line): boolean => !!l.board && away.has(l.board);
  const fit = (l: Line, s: Site): number => {
    const v = fitScore(l, s.r.name, s.kind);
    return apart(l) && v < BY_NAME ? 0 : v;
  };
  const scores = new Map(own.map(l => [l.id, new Map(sites.map(s => [s.r.id, fit(l, s)]))]));
  const score = (l: Line, s: Site): number => scores.get(l.id)?.get(s.r.id) ?? 0;
  const peak = new Map(own.map(l => [l.id, Math.max(0, ...sites.map(s => score(l, s)))]));
  const best = (type: Line['type'], s: Site): Line[] => {
    const all = own.filter(l => l.type === type);
    const top = Math.max(0, ...all.map(l => score(l, s)));
    return top ? all.filter(l => score(l, s) === top) : [];
  };
  const put = (s: Site, k: PlanMark, line: Line, [x, y]: [number, number], { n, t, h }: { n?: number; t?: string; h?: number } = {}): void => {
    if (pts.length >= PLAN_POINTS || (count.get(line.id) ?? 0) >= PLAN_LINE_POINTS) {
      full = true;
      return;
    }
    pts.push({ id: nid(), k, line: line.id, x: onSheet(x, PLAN_GRID), y: onSheet(y, PLAN_GRID * lv.ratio), ...(h === undefined ? {} : { h }), ...(n && n > 1 ? { n } : {}), ...(t ? { t: t.slice(0, PLAN_T_MAX) } : {}) });
    count.set(line.id, (count.get(line.id) ?? 0) + 1);
    touched.add(s.r.id);
    if (k !== 'l' && k !== 'w' && WET.includes(s.kind)) wet.add(s.r.name);
  };
  const roomOf = (p: PlanPoint): string | undefined => {
    const hit = rooms.find(r => insideRoom(r.at, p.x, p.y));
    if (hit) return hit.id;
    const near = rooms.map(r => ({ id: r.id, d: offWallOf(r.at, p.x, p.y) * mm })).sort((a, b) => a.d - b.d)[0];
    return near.d <= IN_WALL ? near.id : undefined;
  };
  const inside = (s: Site, marks: readonly PlanMark[]): PlanPoint[] => pts.filter(p => marks.includes(p.k) && roomOf(p) === s.r.id);

  const lights = new Map(sites.map(s => {
    const top = best('light', s);
    const mate = s.kind === 'kl' ? top.find(l => cooks(l) !== cooks(top[0])) : undefined;
    return [s.r.id, [...top.slice(0, 1), ...(mate ? [mate] : [])]];
  }));
  const absent = (names: string[]): void => {
    if (names.length) miss.push({ room: [...new Set(names)].join(', '), what: 'place', n: names.length });
  };
  absent([...new Set(own.filter(l => apart(l) && !peak.get(l.id)).map(l => l.zone?.trim() || l.name.trim()).filter(Boolean))]);
  const lamps = new Map<string, number>();
  own.filter(l => l.type === 'light').forEach(l => {
    const at = sites.filter(s => lights.get(s.r.id)?.includes(l));
    const all = lampsIn(l, at);
    if (!all || !at.length) return;
    at.forEach((s, k) => lamps.set(l.id + s.r.id, Math.min(PLAN_LAMPS, all.got[k])));
    const there = plan.levels.flatMap(q => q.pts.filter(p => p.line === l.id && p.k === 'l' && !(q.rooms ?? []).some(r => insideRoom(r.at, p.x, p.y) && !isPlainName(r.name)))).reduce((n, p) => n + (p.n ?? 1), 0);
    absent(all.lost.slice(there));
  });
  const doors = new Map(here.map(s => [s.r.id, switchAt(lv, s.r, s.kind, !!s.rule.out, mm)]));
  const close = (p: PlanPoint, at: [number, number] | null | undefined): boolean => !!at && Math.hypot(p.x - at[0], p.y - at[1]) * mm <= SAME;
  const switched = (s: Site): boolean =>
    lv.pts.some(p => p.k === 'w' && close(p, doors.get(s.r.id))) ||
    lv.pts.some(p => p.k === 'w' && roomOf(p) === s.r.id && !here.some(q => q !== s && close(p, doors.get(q.r.id))));

  for (const s of here) {
    const light = lights.get(s.r.id) ?? [];
    if (!light.length) {
      miss.push({ room: s.r.name, what: 'light' });
      continue;
    }
    if (!inside(s, ['l']).length) {
      const { x, y, ux, uy, w, h } = mainBox(s.r.at);
      const long = Math.max(w, h) > Math.min(w, h) * LONG;
      const each = light.map(line => ({ line, n: lamps.get(line.id + s.r.id) ?? (long && light.length < 2 ? 2 : 1) }));
      const [one] = each;
      const lit = long && !each[1] && one.n > 1 ? [{ ...one, n: Math.ceil(one.n / 2) }, { ...one, n: Math.floor(one.n / 2) }] : each;
      lit.forEach(({ line, n }, k) => {
        const part = lit.length < 2 ? 0 : k ? 0.25 : -0.25;
        put(s, 'l', line, w >= h ? [x + ux * w * part, y + uy * w * part] : [x - uy * h * part, y + ux * h * part], { n });
      });
    }
    if (switched(s)) continue;
    light.forEach((line, k) => {
      const at = switchAt(lv, s.r, s.kind, !!s.rule.out, mm, k);
      if (at) put(s, 'w', line, at);
      else if (!k) miss.push({ room: s.r.name, what: 'door' });
    });
  }

  const plain = new Map<string, Line[]>();
  const single = (s: Site): Line[] => own.filter(l => l.type === 'socket' && isDevice(l) && peak.get(l.id) && sites.find(q => score(l, q) === peak.get(l.id)) === s);
  const load = new Map<string, number>();
  for (const s of sites) {
    const named = own.filter(l => l.type === 'socket' && score(l, s) >= 2 && score(l, s) === peak.get(l.id));
    const top = best('socket', s);
    const mates = named.length || !top.length || score(top[0], s) < 2 ? named : top;
    const group = mates.filter(l => !isDevice(l));
    const whole = s.rule.s > 0 && !group.some(l => s.kind !== 'kl' || !cooks(l));
    const common = own.filter(l => l.type === 'socket' && !isDevice(l) && score(l, s) === 1);
    const from = common.some(isSockets) ? common.filter(isSockets) : common;
    if (whole && from.length) {
      const next = from.reduce((a, b) => ((load.get(b.id) ?? 0) < (load.get(a.id) ?? 0) ? b : a));
      load.set(next.id, (load.get(next.id) ?? 0) + s.area);
      group.push(next);
    }
    plain.set(s.r.id, group);
  }
  const share = new Map<string, number>();
  own.filter(l => posts(l)).forEach(l => {
    const at = sites.filter(s => plain.get(s.r.id)?.includes(l));
    deal(Math.max(0, posts(l) - at.length), at.map(s => framesOf(s) * (s.rule.n ?? 1)), at.map(() => 1)).forEach((n, k) => share.set(l.id + at[k].r.id, n));
  });

  const power = new Map<string, Frame[]>();
  own.filter(l => l.type === 'power').forEach(line => {
    const goal = devices(line).map((t, k, all) => {
      const named = sitesFor(t, sites).filter(s => score(line, s) > 0);
      const rank = (named.length ? named : sites).map(s => ({ s, v: score(line, s) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
      const fit = rank.filter(x => x.v === rank[0].v || (rank[0].v < 2 && !named.length));
      const copy = all.slice(0, k).filter(q => q === t).length;
      return { t, s: fit.length ? fit[copy % fit.length].s : undefined, done: false };
    });
    const there = plan.levels.flatMap((q, k) => q.pts.filter(p => p.line === line.id && (p.k === 'o' || p.k === 's')).map(p => ({ t: (p.t ?? '').trim(), lv: k })));
    const known = (p: { t: string; lv: number }) => goal.find(g => !g.done && g.t.slice(0, PLAN_T_MAX) === p.t && g.s?.lv === p.lv) ?? goal.find(g => !g.done && g.t.slice(0, PLAN_T_MAX) === p.t);
    const rest = there.filter(p => {
      const g = known(p);
      if (g) g.done = true;
      return !g;
    });
    goal.filter(g => !g.done).slice(0, rest.length).forEach(g => { g.done = true; });
    const lost = goal.filter(g => !g.done && !g.s);
    if (lost.length < goal.length) absent(lost.map(g => g.t));
    goal.forEach(({ t, s, done }) => {
      if (!done && s?.lv === i) power.set(s.r.id, [...(power.get(s.r.id) ?? []), { line, k: 'o', t, ...heightOf(t, lv.ceil) }]);
    });
  });

  for (const s of here) {
    const { rule, kind } = s;
    const gang = rule.n ?? 1;
    const group = plain.get(s.r.id) ?? [];
    const alone = single(s);
    const fresh = !inside(s, ['s']).length;
    if (rule.s && fresh && !group.length) miss.push({ room: s.r.name, what: 'socket' });
    const main: Frame[] = [];
    const row: Frame[] = [];
    const around: Frame[] = [];
    const cook = kind === 'kitchen' || kind === 'kl';
    if (fresh) {
      const free = group.filter(l => !posts(l));
      const split = kind === 'kl' && group.some(cooks) && group.some(l => !cooks(l));
      const typical = deal(Math.max(0, framesOf(s) - free.length), free.map(() => 1), free.map(() => 1));
      group.forEach(l => {
        const n = posts(l) ? share.get(l.id + s.r.id) ?? 1 : typical[free.indexOf(l)] * (rule.s ? gang : 1);
        const work = kind === 'kitchen' ? n : kind !== 'kl' ? 0 : split ? (cooks(l) ? (posts(l) ? n : WORK_POSTS) : 0) : Math.min(WORK_POSTS, Math.floor(n / 2));
        main.push(...pack(l, work, gang, WORK_H));
        if (!split || !cooks(l)) around.push(...pack(l, n - work, gang, cook ? undefined : rule.h));
      });
      alone.forEach(l => {
        const all = devices(l);
        (cook && cooks(l) ? row : around).push(...[...all, ...Array.from({ length: Math.max(0, posts(l) - all.length) }, () => '')].map((t): Frame => ({ line: l, k: 's', t, ...(t ? heightOf(t, lv.ceil) : {}) })));
      });
    }
    (power.get(s.r.id) ?? []).forEach(f => (cook && (kind === 'kitchen' || cooks(f.line) || COOKING.test(plainText(f.t ?? ''))) ? row : around).push(f));

    const lost: Frame[] = [];
    const walls = (): Free[] => freeWalls(lv, s.r, mm, inside(s, ['s', 'w', 'o']).map(p => [p.x, p.y]));
    const need = main.length + row.length;
    if (need) {
      const long = walls().sort((a, b) => b.b - b.a - (a.b - a.a));
      let room = 0;
      const used = long.filter(w => {
        if (room >= need) return false;
        room += Math.max(1, Math.floor(((w.b - w.a) * mm) / NEAR));
        return true;
      });
      const at = spread(used, need, mm);
      const works = Math.min(main.length, Math.max(0, at.length - row.length));
      const work = new Set(Array.from({ length: works }, (_x, k) => Math.floor(((k + 0.5) * at.length) / works)));
      const queue = [...row];
      const lead = [...main];
      at.forEach((p, k) => {
        const f = work.has(k) ? lead.shift() : queue.shift();
        if (f) put(s, f.k, f.line, p, f);
      });
      lost.push(...queue, ...lead);
    }
    if (around.length) {
      const at = spread(walls(), around.length, mm);
      const order = [...around.filter(f => f.t), ...around.filter(f => !f.t)].slice(0, at.length);
      const stay = around.filter(f => order.includes(f));
      stay.forEach((f, k) => put(s, f.k, f.line, at[k], f));
      lost.push(...around.filter(f => !order.includes(f)));
    }
    if (lost.length) {
      const names = [...new Set(lost.flatMap(f => (f.t ? [f.t] : [])))];
      miss.push({ room: s.r.name + (names.length ? ' (' + names.join(', ') + ')' : ''), what: 'wall', n: lost.length });
    }
  }
  const n = pts.length - lv.pts.length;
  return { plan: n ? { ...plan, levels: plan.levels.map((q, k) => (k === i ? { ...q, pts } : q)) } : plan, n, rooms: touched.size, miss, wet: [...wet], full };
}

export const canFill = (lv: PlanLevel): boolean => !!unitMm(lv) && !!lv.rooms?.some(r => !isPlainName(r.name));
