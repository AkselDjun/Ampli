import type { Cfg, Content, Line, Room, RoomApp } from './types';
import { assemble } from './rooms';
import { HEAD_LINE, parseRooms } from './roomtext';
import { defaultCfg } from './templates';
import { KO_FLAT, KO_HOUSE } from './norms';
import { balanceLines } from './calc';
import { isWetRoom } from './wet';
import { KITCHEN_LIVING, isLivingKind, kindOf, kindTitle, numberNames } from './roomkinds';
import type { RoomKind } from './roomkinds';
import type { PhotoRoom } from './planlabels';
import { nid } from './ids';
import { pn } from './format';

export type PlanKey = 'room' | 'kitchen' | 'bath' | 'wc' | 'hall' | 'balcony';
export type PlanCounts = Record<PlanKey, number>;
export type PlanWhere = 'kitchen' | 'bath' | 'wc' | 'hall' | 'balcony' | 'bedrooms' | 'child' | 'living' | 'study' | 'laundry' | 'boiler' | 'garage' | 'rooms';

export const PLAN_NOTE_MAX = 1000;
export const PLAN_PHOTO_MAX = 15 * 1024 * 1024;
export const OUTDOOR = 'Улица';
export const ROOMS_ZONE = 'Комнаты';
export const PLAN_PHOTOS = 4;
export const PLAN_ROOMS_MAX = 40;
const KL = KITCHEN_LIVING;

const COUNT_MAX: Record<PlanKey, number> = { room: 12, kitchen: 3, bath: 5, wc: 5, hall: 5, balcony: 5 };
const COUNT_KEYS = Object.keys(COUNT_MAX) as PlanKey[];

export interface PlanRoom {
  name: string;
  area?: number;
  from?: 'photo' | 'area' | 'text' | 'added';
}

export interface PlanFound {
  id: string;
  name: string;
  where: PlanWhere[];
  n: number;
  total?: boolean;
}

export interface PlanText {
  counts: Partial<PlanCounts>;
  found: PlanFound[];
  child: boolean;
  study: boolean;
  extra: RoomKind[];
}

export interface PlanInput {
  name: string;
  house: boolean;
  elec: boolean;
  supply: number;
  alloc: number;
  rooms: Pick<PlanRoom, 'name' | 'area'>[];
  text: string;
}

export interface PlanPlaced {
  name: string;
  rooms: string[];
}

export interface PlanDraft {
  content: Content;
  rooms: Room[];
  found: PlanPlaced[];
  skipped: string[];
}

type Tag = RoomApp['tag'];
type Home = PlanKey | 'out' | 'sauna' | 'wash' | 'heat';

interface Extra {
  id: string;
  name: string;
  w: number;
  tag: Tag;
  rx: RegExp;
  home: Home;
}

export const EXTRAS: Extra[] = [
  { id: 'induction', name: 'Индукционная варочная панель', w: 7200, tag: 'p', rx: /индукц/, home: 'kitchen' },
  { id: 'hob', name: 'Варочная панель', w: 4500, tag: 'p', rx: /(?<![а-яё])варочн|электроплит/, home: 'kitchen' },
  { id: 'oven', name: 'Духовой шкаф', w: 3500, tag: 'p', rx: /духов/, home: 'kitchen' },
  { id: 'dish', name: 'Посудомоечная машина', w: 1900, tag: 'p', rx: /посудомо|пмм/, home: 'kitchen' },
  { id: 'wash', name: 'Стиральная машина', w: 2200, tag: 'p', rx: /стирал|стиралк/, home: 'wash' },
  { id: 'dry', name: 'Сушильная машина', w: 2500, tag: 'p', rx: /сушил/, home: 'wash' },
  { id: 'heater', name: 'Водонагреватель', w: 2000, tag: 'p', rx: /бойлер|водонагрев/, home: 'heat' },
  { id: 'floor', name: 'Тёплый пол', w: 600, tag: 'p', rx: /т[её]пл\S*\s+пол/, home: 'bath' },
  { id: 'ac', name: 'Кондиционер', w: 900, tag: 'p', rx: /кондиц|сплит/, home: 'room' },
  { id: 'boiler', name: 'Электрокотёл', w: 9000, tag: 'p', rx: /электрокот/, home: 'hall' },
  { id: 'ev', name: 'Зарядка электромобиля', w: 7400, tag: 'p', rx: /электромобил|wallbox|зарядн\S*\s+станц/, home: 'out' },
  { id: 'sauna', name: 'Электрокаменка', w: 6000, tag: 'p', rx: /саун|каменк/, home: 'sauna' },
  { id: 'led', name: 'LED-подсветка', w: 50, tag: 'l', rx: /подсветк|led|лент/, home: 'kitchen' }
];

const WHERE: [PlanWhere, RegExp][] = [
  ['kitchen', /кухн/],
  ['bath', /ванн|душ/],
  ['wc', /санузл|туалет|с\/у/],
  ['hall', /коридор|прихож|холл/],
  ['balcony', /балкон|лодж/],
  ['bedrooms', /спальн/],
  ['child', /детск/],
  ['living', /гостин|зал(?![а-яё])/],
  ['study', /кабинет/],
  ['laundry', /постироч|прачеч/],
  ['boiler', /котельн|топочн/],
  ['garage', /гараж/],
  ['rooms', /(?<!(?:ванн|душев|туалетн|детск|гостин|гардеробн|постирочн|котельн)[а-я]*\s+)комнат|кажд|везде|всех/]
];

const WORD_N: [RegExp, number][] = [[/^одн/, 1], [/^дв/, 2], [/^тр/, 3], [/^четыр/, 4], [/^пят/, 5]];

const toN = (w: string): number => {
  const d = parseInt(w, 10);
  if (Number.isFinite(d)) return d;
  return WORD_N.find(([rx]) => rx.test(w))?.[1] ?? 0;
};

const NUM = '(\\d+|одн\\S*|дв\\S*|тр\\S*|четыр\\S*|пят\\S*)';
const ROOMS_RX = [
  new RegExp('(?:^|[^\\d])(\\d)\\s*[-–]?\\s*(?:х\\s*)?комн'),
  new RegExp('(одн|дв|тр[её]|четыр[её]|пят)[а-яё]*\\s*-?\\s*комнатн'),
  /(одн|дв|тр|четыр)[её]?у?шк/
];

const clamp = (k: PlanKey, n: number): number => Math.min(COUNT_MAX[k], Math.max(0, Math.round(n)));

function readCounts(t: string): Partial<PlanCounts> {
  const c: Partial<PlanCounts> = {};
  for (const rx of ROOMS_RX) {
    const m = t.match(rx);
    if (m && toN(m[1])) {
      c.room = toN(m[1]);
      break;
    }
  }
  const sp = t.match(new RegExp(NUM + '\\s+спал'));
  if (sp && toN(sp[1])) c.room = Math.max(c.room ?? 0, toN(sp[1]) + 1);
  if (/студи|кухн[яиюе]?[-\s]+(?:гостин|столов)/.test(t)) {
    c.kitchen = 0;
    if (c.room === undefined) c.room = 1;
  }
  if (/раздельн/.test(t) || new RegExp('(?:2|два|две)\\s+(?:санузл|с/у)').test(t)) {
    c.bath = 1;
    c.wc = 1;
  } else if (/совмещ/.test(t)) {
    c.bath = 1;
    c.wc = 0;
  }
  const bal = t.match(new RegExp(NUM + '\\s+(?:балкон|лодж)'));
  if (bal && toN(bal[1])) c.balcony = toN(bal[1]);
  else if (/балкон|лоджи/.test(t)) c.balcony = 1;
  (Object.keys(c) as PlanKey[]).forEach(k => { c[k] = clamp(k, c[k] as number); });
  return c;
}

const TEXT_KINDS: RoomKind[] = ['dining', 'laundry', 'stairs', 'wardrobe', 'storage', 'terrace', 'boiler', 'garage', 'workshop', 'gym', 'pool'];
const WITHOUT = /(?<![а-яё])без\s+[а-яё/]+/g;

const PER_ROOM = /кажд|везде|(?<![а-я])по\s+(?:\d|одн|дв|тр)/;

const clauses = (t: string): string[] => t.split(/[,;.\n]+/).map(x => x.trim()).filter(Boolean);

export function readPlanText(text: string): PlanText {
  const all = String(text ?? '').slice(0, PLAN_NOTE_MAX);
  const free = all.split('\n').filter(l => !HEAD_LINE.test(l)).join('\n').toLowerCase().replace(/ё/g, 'е').replace(WITHOUT, ' ');
  const raw = all.toLowerCase().replace(WITHOUT, ' ');
  const words = free.replace(/кухн[а-я]*[\s-]+столов[а-я]*/g, ' ').split(/[^а-я]+/).map(w => kindOf(w));
  const found: (PlanFound & { at: number })[] = [];
  let at = 0;
  for (const cl of clauses(free)) {
    const where = WHERE.filter(([, rx]) => rx.test(cl)).map(([k]) => k);
    for (const ex of EXTRAS) {
      const m = cl.match(ex.rx);
      if (!m) continue;
      const before = cl.slice(0, m.index).match(new RegExp(NUM + '\\s*(?:шт\\S*\\s*)?$'));
      const n = Math.min(4, Math.max(1, before ? toN(before[1]) || 1 : 1));
      const total = !!before && toN(before[1]) > 0 && !PER_ROOM.test(cl);
      const have = found.find(f => f.id === ex.id);
      if (have) {
        where.forEach(w => { if (!have.where.includes(w)) have.where.push(w); });
        have.n = Math.max(have.n, n);
        have.total = have.total || total;
      } else found.push({ id: ex.id, name: ex.name, where: [...where], n, total, at: at + (m.index ?? 0) });
    }
    at += cl.length + 1;
  }
  const out = found.some(f => f.id === 'induction') ? found.filter(f => f.id !== 'hob') : found;
  return {
    counts: readCounts(raw),
    found: out.sort((a, b) => a.at - b.at).map(f => ({ id: f.id, name: f.name, where: f.where, n: f.n, ...(f.total ? { total: true } : {}) })),
    child: /детск/.test(raw),
    study: /кабинет/.test(raw),
    extra: TEXT_KINDS.filter(k => words.includes(k))
  };
}

const BASE_FLAT: PlanCounts = { room: 1, kitchen: 1, bath: 1, wc: 0, hall: 1, balcony: 0 };
const BASE_HOUSE: PlanCounts = { room: 3, kitchen: 1, bath: 1, wc: 1, hall: 1, balcony: 0 };

const keyOf = (k: RoomKind): PlanKey | null => {
  if (isLivingKind(k)) return 'room';
  if (k === 'toilet') return 'bath';
  return k === 'kitchen' || k === 'bath' || k === 'wc' || k === 'hall' || k === 'balcony' ? k : null;
};

const KEY_TITLE: Record<Exclude<PlanKey, 'room'>, string> = { kitchen: 'Кухня', bath: 'Ванная', wc: 'Туалет', hall: 'Коридор', balcony: 'Балкон' };

export function planRooms(house: boolean, t: PlanText, photo: PhotoRoom[] = []): PlanRoom[] {
  const base = house ? BASE_HOUSE : BASE_FLAT;
  const out = photo.map((r): PlanRoom => ({ name: r.name, from: r.guess ? 'area' : 'photo', ...(r.area !== undefined ? { area: r.area } : {}) }));
  const kinds = photo.map(r => r.kind);
  const keys = kinds.map(keyOf);
  const open = kinds.includes('kl') || (!photo.length && t.counts.kitchen === 0);
  for (const k of COUNT_KEYS) {
    if (keys.includes(k)) continue;
    if (k === 'kitchen' && open) continue;
    const said = t.counts[k];
    if (photo.length && said === undefined && (k === 'wc' || k === 'balcony')) continue;
    const n = photo.length ? Math.max(said ?? 1, k === 'kitchen' ? 1 : 0) : said ?? (k === 'wc' && t.counts.bath !== undefined ? 0 : base[k]);
    const from = photo.length ? 'added' : said === undefined ? undefined : 'text';
    const names = k === 'room' ? livingNames(n, open, t) : Array.from({ length: n }, () => (k === 'wc' && t.counts.bath === 0 ? 'Санузел' : KEY_TITLE[k]));
    names.forEach(name => out.push({ name, ...(from ? { from } : {}) }));
  }
  t.extra.filter(k => !kinds.includes(k)).forEach(k => out.push({ name: kindTitle(k), from: 'text' }));
  return numberNames(out.map(r => r.name)).map((name, i) => ({ ...out[i], name })).slice(0, PLAN_ROOMS_MAX);
}

export type AppDef = [string, number, Tag];

const KITCHEN: AppDef[] = [['Светильники', 90, 'l'], ['Чайник', 2200, 's'], ['Микроволновая печь', 1200, 's'], ['Холодильник', 150, 's'], ['Вытяжка', 200, 's']];
const LIVING: AppDef[] = [['Люстра', 180, 'l'], ['Телевизор', 150, 's'], ['Компьютер', 400, 's'], ['Пылесос', 1600, 's']];
const BEDROOM: AppDef[] = [['Светильники', 120, 'l'], ['Телевизор', 150, 's'], ['Зарядки и мелкая техника', 200, 's']];
const DESK: AppDef[] = [['Светильники', 120, 'l'], ['Компьютер', 400, 's'], ['Зарядки и мелкая техника', 200, 's']];
const BATH: AppDef[] = [['Светильники', 60, 'l'], ['Фен', 1800, 's']];
const WC: AppDef[] = [['Светильник', 40, 'l']];
const HALL: AppDef[] = [['Светильники', 100, 'l']];
const BALCONY: AppDef[] = [['Светильник', 30, 'l'], ['Розетка на балконе', 300, 's']];
const STREET: AppDef[] = [['Освещение двора', 200, 'l'], ['Уличная розетка', 1500, 's']];
const SAUNA: AppDef[] = [['Светильник', 40, 'l']];
const DINING: AppDef[] = [['Люстра', 120, 'l'], ['Мелкая техника', 500, 's']];
const CLOSET: AppDef[] = [['Светильник', 40, 'l']];
const LAUNDRY: AppDef[] = [['Светильник', 60, 'l'], ['Утюг', 2200, 's']];
const BOILER: AppDef[] = [['Светильник', 60, 'l'], ['Розетка для обслуживания', 500, 's']];
const GARAGE: AppDef[] = [['Светильники', 120, 'l'], ['Электроинструмент', 1500, 's']];
const TERRACE: AppDef[] = [['Светильники', 60, 'l'], ['Розетка на террасе', 1000, 's']];
const OTHER: AppDef[] = [['Светильники', 100, 'l'], ['Розетки', 500, 's']];

export const DEFS: Record<RoomKind, AppDef[]> = {
  kl: [...KITCHEN, ...LIVING.slice(1)], kitchen: KITCHEN, dining: DINING, living: LIVING, bedroom: BEDROOM, child: DESK, study: DESK, room: LIVING,
  bath: BATH, toilet: WC, wc: WC, laundry: LAUNDRY, hall: HALL, stairs: CLOSET, wardrobe: CLOSET, storage: CLOSET,
  balcony: BALCONY, terrace: TERRACE, boiler: BOILER, garage: GARAGE, workshop: GARAGE, gym: DESK, sauna: SAUNA, pool: SAUNA, other: OTHER
};
const BIG_TOILET_M2 = 3;
const APART: readonly RoomKind[] = ['boiler', 'garage', 'workshop'];

export const mk = (name: string, defs: AppDef[], kitchen = false): Room => ({
  id: nid(),
  name,
  ...(kitchen ? { kitchen: true } : {}),
  apps: defs.map(([n, w, tag]) => ({ id: nid(), name: n, w, n: 1, tag }))
});

function livingNames(n: number, kitchenLiving: boolean, t: PlanText): string[] {
  if (n <= 0) return [];
  const first = kitchenLiving ? KL : n === 1 ? 'Комната' : 'Гостиная';
  const names = [first];
  if (n >= 2) names.push('Спальня');
  if (n >= 3 && t.child) names.push('Детская');
  if (names.length < n && t.study) names.push('Кабинет');
  let k = 2;
  while (names.length < n) names.push('Спальня ' + k++);
  return names.slice(0, n);
}

export const SOCKET_SPLIT_W = 3000;

const appSum = (l: Line): number => l.apps.reduce((s, a) => s + pn(a.w, 0) * pn(a.n, 1), 0);

function splitHeavy(l: Line): Line[] {
  if (l.type !== 'socket' || l.apps.length < 2 || appSum(l) <= SOCKET_SPLIT_W) return [l];
  const bins: Line['apps'][] = [[], []];
  const w = [0, 0];
  [...l.apps].sort((a, b) => pn(b.w, 0) * pn(b.n, 1) - pn(a.w, 0) * pn(a.n, 1)).forEach(a => {
    const i = w[0] <= w[1] ? 0 : 1;
    bins[i].push(a);
    w[i] += pn(a.w, 0) * pn(a.n, 1);
  });
  return bins.map((apps, i) => ({ ...l, id: i ? nid() : l.id, name: i ? l.name + ' 2' : l.name, apps: l.apps.filter(a => apps.includes(a)) }));
}

const pushApp = (r: Room, name: string, w: number, n: number, tag: Tag): void => {
  r.apps.push({ id: nid(), name, w, n, tag });
};

export function zoneLines(all: Room[], house: boolean): Line[] {
  const wet = (r: Room): boolean => isWetRoom(r.name);
  const isOut = (r: Room): boolean => r.name === OUTDOOR || (house && kindOf(r.name) === 'terrace');
  const apart = (r: Room): boolean => !isOut(r) && !wet(r) && APART.includes(kindOf(r.name));
  const dry = all.filter(r => !isOut(r) && !apart(r)).map(r => (wet(r) ? { ...r, apps: r.apps.filter(a => a.tag === 'l') } : r));
  const keep = new Set(all.filter(r => r.kitchen || wet(r) || isOut(r) || apart(r)).map(r => r.name));
  const zoned = (l: Line): Line => {
    const z = l.zone ?? '';
    if (isWetRoom(z)) return { ...l, wet: true };
    if (keep.has(z) || z === ROOMS_ZONE) return l;
    return { ...l, zone: ROOMS_ZONE, ...(l.type === 'power' && z ? { name: (l.name + ': ' + z).slice(0, 60) } : {}) };
  };
  const lines: Line[] = assemble(dry).flatMap(splitHeavy).map(zoned);
  all.filter(r => wet(r) && !isOut(r)).forEach(r => {
    assemble([{ ...r, apps: r.apps.filter(a => a.tag !== 'l') }]).forEach(l => lines.push({ ...l, wet: true }));
  });
  all.filter(apart).forEach(r => lines.push(...assemble([r])));
  assemble(all.filter(isOut)).forEach(l => lines.push({ ...l, zone: OUTDOOR, out: true }));
  const order = [...new Set(lines.map(l => l.zone ?? ''))];
  lines.sort((a, b) => order.indexOf(a.zone ?? '') - order.indexOf(b.zone ?? ''));
  return lines;
}

export function planDraft(input: PlanInput): PlanDraft {
  const t = readPlanText(input.text);
  const has = (id: string): boolean => t.found.some(f => f.id === id);
  const given = input.rooms.slice(0, PLAN_ROOMS_MAX);
  const names = numberNames(given.map(r => r.name));
  const kinds = new Map<Room, RoomKind>();
  const kindsIn = names.map(kindOf);
  const mainBath = kindsIn.includes('bath') ? -1 : kindsIn.indexOf(kindsIn.includes('toilet') ? 'toilet' : 'wc');
  const rooms = names.map((name, i) => {
    const kind = kindsIn[i];
    const full = i === mainBath || (kind === 'toilet' && (given[i].area ?? 0) >= BIG_TOILET_M2);
    const r = mk(name, full ? BATH : DEFS[kind], kind === 'kitchen' || kind === 'kl');
    kinds.set(r, kind);
    return r;
  });
  const of = (...k: RoomKind[]): Room[] => rooms.filter(r => k.includes(kinds.get(r) as RoomKind));
  const living = rooms.filter(r => isLivingKind(kinds.get(r) as RoomKind));
  const kitchens = of('kitchen', 'kl');
  const baths = mainBath >= 0 ? [rooms[mainBath], ...of('toilet').filter(r => r !== rooms[mainBath])] : of('bath');
  const wcs = of('wc', 'toilet');
  const halls = of('hall');
  const street = input.house ? [mk(OUTDOOR, STREET)] : [];
  const extraRooms: Room[] = [];
  const cook = kitchens[0];
  if (cook && input.elec) {
    if (!has('induction') && !has('hob')) pushApp(cook, 'Варочная панель', 4500, 1, 'p');
    if (!has('oven')) pushApp(cook, 'Духовой шкаф', 2500, 1, 'p');
  }
  const wetFirst = baths[0] ?? wcs[0];
  const washing = of('laundry')[0] ?? wetFirst;
  if (!has('wash') && washing) pushApp(washing, 'Стиральная машина', 2200, 1, 'p');
  const byWhere = (w: PlanWhere): Room[] => {
    switch (w) {
      case 'kitchen': return kitchens;
      case 'bath': return baths.length ? baths : wcs;
      case 'wc': return wcs.length ? wcs : baths;
      case 'hall': return halls;
      case 'balcony': return of('balcony');
      case 'bedrooms': return of('bedroom');
      case 'child': return of('child');
      case 'living': return of('living', 'room', 'kl');
      case 'study': return of('study');
      case 'laundry': return of('laundry');
      case 'boiler': return of('boiler');
      case 'garage': return of('garage');
      case 'rooms': return living;
    }
  };
  const homeOf = (h: Home): Room | undefined => {
    if (h === 'sauna') {
      const have = of('sauna')[0];
      if (have) return have;
      const r = mk('Сауна', SAUNA);
      extraRooms.push(r);
      return r;
    }
    if (h === 'out') return of('garage')[0] ?? street[0] ?? halls[0] ?? living[0];
    if (h === 'room') return living[0];
    if (h === 'kitchen') return cook ?? living[0];
    if (h === 'wash') return washing ?? cook ?? living[0];
    if (h === 'heat') return of('boiler')[0] ?? wetFirst ?? cook ?? living[0];
    if (h === 'bath') return wetFirst ?? cook ?? living[0];
    return of('boiler')[0] ?? halls[0] ?? living[0];
  };
  const placed: PlanPlaced[] = [];
  t.found.forEach(f => {
    const ex = EXTRAS.find(x => x.id === f.id) as Extra;
    const seen = new Set<string>();
    let targets = f.where.flatMap(byWhere).filter(r => (seen.has(r.id) ? false : (seen.add(r.id), true)));
    if (!targets.length) {
      const h = homeOf(ex.home);
      targets = h ? [h] : [];
    }
    const share = (i: number): number => (f.total ? Math.floor(f.n / targets.length) + (i < f.n % targets.length ? 1 : 0) : f.n);
    targets = targets.filter((r, i) => {
      const n = share(i);
      if (n) pushApp(r, ex.name, ex.w, n, ex.tag);
      return n > 0;
    });
    if (targets.length) placed.push({ name: ex.name + (f.n > 1 ? ' × ' + f.n : ''), rooms: targets.map(r => r.name) });
  });
  const listed = parseRooms(input.text.slice(0, PLAN_NOTE_MAX).split('\n').filter(l => HEAD_LINE.test(l)).join('\n'));
  const all = [...rooms, ...extraRooms, ...street];
  listed.rooms.forEach(r => {
    const same = all.find(x => x.name.toLowerCase() === r.name.toLowerCase());
    if (same) same.apps.push(...r.apps);
    else {
      all.splice(all.length - street.length, 0, r);
    }
  });
  const lines = zoneLines(all, input.house);
  const house = input.house;
  const supply = input.supply === 3 ? 3 : 1;
  const alloc = pn(input.alloc, 15) > 0 ? pn(input.alloc, 15) : 15;
  const cfg: Cfg = house
    ? { ...defaultCfg(), ko: KO_HOUSE, supply, alloc, zs: 0.8, obj: 'house', sip: 20, spd: 'on' }
    : { ...defaultCfg(), ko: KO_FLAT, supply, alloc };
  const three = supply === 3;
  const phased = three
    ? balanceLines(lines.map(l => (l.type === 'power' && l.apps.some(a => pn(a.w, 0) > 7400) ? { ...l, phase: '3' as const } : l)), cfg)
    : lines;
  return {
    content: { sample: false, cfg, lines: phased },
    rooms: all.filter(r => r.apps.length > 0),
    found: placed,
    skipped: listed.skipped
  };
}

export const cooksOnGas = (text: string): boolean => /газ(?!он|об[её]т|ет)/i.test(text.replace(/газ[а-яё]*\s+(?:кот[её]л|колонк|бойлер|отоплен|конвектор)[а-яё]*|(?:кот[её]л|колонк|бойлер|отоплен|конвектор)[а-яё]*\s+(?:на\s+)?газ[а-яё]*/gi, ' '));
