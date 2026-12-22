import type { Cfg, Content, Line, Room, RoomApp } from './types';
import { assemble } from './rooms';
import { parseRooms } from './roomtext';
import { defaultCfg } from './templates';
import { KO_FLAT, KO_HOUSE } from './norms';
import { balanceLines } from './calc';
import { isWetRoom } from './wet';
import { nid } from './ids';
import { pn } from './format';

export type PlanKey = 'room' | 'kitchen' | 'bath' | 'wc' | 'hall' | 'balcony';
export type PlanCounts = Record<PlanKey, number>;
export type PlanWhere = 'kitchen' | 'bath' | 'wc' | 'hall' | 'balcony' | 'bedrooms' | 'child' | 'living' | 'study' | 'rooms';

export const PLAN_NOTE_MAX = 1000;
export const PLAN_PHOTO_MAX = 15 * 1024 * 1024;
export const OUTDOOR = 'Улица';
export const ROOMS_ZONE = 'Комнаты';
const KL = 'Кухня-гостиная';

export const PLAN_KEYS: { key: PlanKey; title: string; sub: string; min: number; max: number }[] = [
  { key: 'room', title: 'Жилые комнаты', sub: 'гостиная, спальни, детская', min: 1, max: 8 },
  { key: 'kitchen', title: 'Кухня', sub: '0, если кухня-гостиная', min: 0, max: 2 },
  { key: 'bath', title: 'Ванная', sub: 'или совмещённый санузел', min: 0, max: 3 },
  { key: 'wc', title: 'Туалет', sub: 'при раздельном санузле', min: 0, max: 3 },
  { key: 'hall', title: 'Коридор, прихожая', sub: '', min: 0, max: 3 },
  { key: 'balcony', title: 'Балкон, лоджия', sub: '', min: 0, max: 3 }
];

export interface PlanFound {
  id: string;
  name: string;
  where: PlanWhere[];
  n: number;
}

export interface PlanText {
  counts: Partial<PlanCounts>;
  found: PlanFound[];
  child: boolean;
  study: boolean;
}

export interface PlanInput {
  name: string;
  house: boolean;
  elec: boolean;
  supply: number;
  alloc: number;
  counts: PlanCounts;
  text: string;
  names?: string[];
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
type Home = PlanKey | 'out' | 'sauna';

interface Extra {
  id: string;
  name: string;
  w: number;
  tag: Tag;
  rx: RegExp;
  home: Home;
}

const EXTRAS: Extra[] = [
  { id: 'induction', name: 'Индукционная варочная панель', w: 7200, tag: 'p', rx: /индукц/, home: 'kitchen' },
  { id: 'hob', name: 'Варочная панель', w: 4500, tag: 'p', rx: /варочн|электроплит/, home: 'kitchen' },
  { id: 'oven', name: 'Духовой шкаф', w: 3500, tag: 'p', rx: /духов/, home: 'kitchen' },
  { id: 'dish', name: 'Посудомоечная машина', w: 1900, tag: 'p', rx: /посудомо|пмм/, home: 'kitchen' },
  { id: 'wash', name: 'Стиральная машина', w: 2200, tag: 'p', rx: /стирал|стиралк/, home: 'bath' },
  { id: 'dry', name: 'Сушильная машина', w: 2500, tag: 'p', rx: /сушил/, home: 'bath' },
  { id: 'heater', name: 'Водонагреватель', w: 2000, tag: 'p', rx: /бойлер|водонагрев/, home: 'bath' },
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
  ['rooms', /комнат|кажд|везде|всех/]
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
const HEAD_LINE = /^\s*[^:\d]{2,40}:/;

const clamp = (k: PlanKey, n: number): number => {
  const d = PLAN_KEYS.find(x => x.key === k);
  return d ? Math.min(d.max, Math.max(d.min, Math.round(n))) : n;
};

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
  if (/студи|кухн[яиюе]?[-\s]+гостин/.test(t)) {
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

const clauses = (t: string): string[] => t.split(/[,;.\n]+/).map(x => x.trim()).filter(Boolean);

export function readPlanText(text: string): PlanText {
  const all = String(text ?? '').slice(0, PLAN_NOTE_MAX);
  const free = all.split('\n').filter(l => !HEAD_LINE.test(l)).join('\n').toLowerCase().replace(/ё/g, 'е').replace(/т[е]пл/g, 'тепл');
  const raw = all.toLowerCase();
  const found: (PlanFound & { at: number })[] = [];
  let at = 0;
  for (const cl of clauses(free)) {
    const where = WHERE.filter(([, rx]) => rx.test(cl)).map(([k]) => k);
    for (const ex of EXTRAS) {
      const m = cl.match(ex.rx);
      if (!m) continue;
      const before = cl.slice(0, m.index).match(new RegExp(NUM + '\\s*(?:шт\\S*\\s*)?$'));
      const n = Math.min(4, Math.max(1, before ? toN(before[1]) || 1 : 1));
      const have = found.find(f => f.id === ex.id);
      if (have) {
        where.forEach(w => { if (!have.where.includes(w)) have.where.push(w); });
        have.n = Math.max(have.n, n);
      } else found.push({ id: ex.id, name: ex.name, where: [...where], n, at: at + (m.index ?? 0) });
    }
    at += cl.length + 1;
  }
  const out = found.some(f => f.id === 'induction') ? found.filter(f => f.id !== 'hob') : found;
  return {
    counts: readCounts(raw),
    found: out.sort((a, b) => a.at - b.at).map(f => ({ id: f.id, name: f.name, where: f.where, n: f.n })),
    child: /детск/.test(raw),
    study: /кабинет/.test(raw)
  };
}

export function planCounts(house: boolean, o: { counts?: Partial<PlanCounts>; touched?: Partial<PlanCounts> } = {}): PlanCounts {
  const base: PlanCounts = house
    ? { room: 3, kitchen: 1, bath: 1, wc: 1, hall: 1, balcony: 0 }
    : { room: 1, kitchen: 1, bath: 1, wc: 0, hall: 1, balcony: 0 };
  return { ...base, ...o.counts, ...o.touched };
}

type AppDef = [string, number, Tag];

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

const mk = (name: string, defs: AppDef[], kitchen = false): Room => ({
  id: nid(),
  name,
  ...(kitchen ? { kitchen: true } : {}),
  apps: defs.map(([n, w, tag]) => ({ id: nid(), name: n, w, n: 1, tag }))
});

const numbered = (title: string, n: number): string[] => Array.from({ length: n }, (_, i) => (i ? title + ' ' + (i + 1) : title));

function defaultNames(n: number, kitchenLiving: boolean, t: PlanText): string[] {
  if (n <= 0) return [];
  const first = kitchenLiving ? KL : n === 1 ? 'Комната' : 'Гостиная';
  const names = [first];
  if (n >= 2) names.push('Спальня');
  if (n >= 3 && t.child) names.push('Детская');
  if (names.length < n && t.study) names.push('Кабинет');
  let k = 2;
  while (names.length < n) names.push('Спальня ' + k++);
  return names;
}

const baseName = (s: string): string => s.replace(/\s+\d+$/, '');

function livingNames(n: number, kitchenLiving: boolean, t: PlanText, photo: string[] = []): string[] {
  if (n <= 0) return [];
  const own = photo.map(x => (x === KL && !kitchenLiving ? 'Гостиная' : x));
  if (kitchenLiving && !own.includes(KL)) own.unshift(KL);
  const taken = own.map(baseName);
  const rest = defaultNames(n, kitchenLiving, t).filter(x => {
    const i = taken.indexOf(baseName(x));
    if (i < 0) return true;
    taken.splice(i, 1);
    return false;
  });
  const used = new Set<string>();
  return [...own, ...rest].slice(0, n).map(x => {
    let name = x;
    let k = 2;
    while (used.has(name)) name = baseName(x) + ' ' + k++;
    used.add(name);
    return name;
  });
}

const livingDefs = (name: string): AppDef[] => (/^Спальня/.test(name) ? BEDROOM : name === 'Детская' || name === 'Кабинет' ? DESK : LIVING);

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

export function planDraft(input: PlanInput): PlanDraft {
  const t = readPlanText(input.text);
  const c = input.counts;
  const has = (id: string): boolean => t.found.some(f => f.id === id);
  const kitchenLiving = c.kitchen === 0 && c.room > 0;
  const living = livingNames(clamp('room', c.room), kitchenLiving, t, input.names).map(n => (n === KL ? mk(n, [...KITCHEN, ...LIVING.slice(1)], true) : mk(n, livingDefs(n))));
  const kitchens = numbered('Кухня', clamp('kitchen', c.kitchen)).map(n => mk(n, KITCHEN, true));
  const baths = numbered('Ванная', clamp('bath', c.bath)).map(n => mk(n, BATH));
  const wcs = numbered(c.bath ? 'Туалет' : 'Санузел', clamp('wc', c.wc)).map(n => mk(n, WC));
  if (!c.bath && wcs.length) wcs.forEach(r => { r.apps.push(...mk('', BATH.slice(1)).apps); });
  const halls = numbered('Коридор', clamp('hall', c.hall)).map(n => mk(n, HALL));
  const balconies = numbered('Балкон', clamp('balcony', c.balcony)).map(n => mk(n, BALCONY));
  const street = input.house ? [mk(OUTDOOR, STREET)] : [];
  const extraRooms: Room[] = [];
  const cook = kitchens[0] ?? living.find(r => r.kitchen);
  if (cook && input.elec) {
    if (!has('induction') && !has('hob')) pushApp(cook, 'Варочная панель', 4500, 1, 'p');
    if (!has('oven')) pushApp(cook, 'Духовой шкаф', 2500, 1, 'p');
  }
  const wetFirst = baths[0] ?? wcs[0];
  if (!has('wash') && wetFirst) pushApp(wetFirst, 'Стиральная машина', 2200, 1, 'p');
  const rooms = [...living, ...kitchens, ...baths, ...wcs, ...halls, ...balconies];
  const byWhere = (w: PlanWhere): Room[] => {
    switch (w) {
      case 'kitchen': return kitchens.length ? kitchens : living.filter(r => r.kitchen);
      case 'bath': return baths.length ? baths : wcs;
      case 'wc': return wcs.length ? wcs : baths;
      case 'hall': return halls;
      case 'balcony': return balconies;
      case 'bedrooms': return living.filter(r => /^Спальня/.test(r.name));
      case 'child': return living.filter(r => r.name === 'Детская');
      case 'living': return living.filter(r => ['Гостиная', 'Комната', 'Кухня-гостиная'].includes(r.name));
      case 'study': return living.filter(r => r.name === 'Кабинет');
      case 'rooms': return living;
    }
  };
  const homeOf = (h: Home): Room | undefined => {
    if (h === 'sauna') {
      const r = mk('Сауна', SAUNA);
      extraRooms.push(r);
      return r;
    }
    if (h === 'out') return street[0] ?? halls[0] ?? living[0];
    if (h === 'room') return living[0];
    if (h === 'kitchen') return cook ?? living[0];
    if (h === 'bath') return wetFirst ?? cook ?? living[0];
    return halls[0] ?? living[0];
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
    targets.forEach(r => pushApp(r, ex.name, ex.w, f.n, ex.tag));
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
  const isOut = (r: Room): boolean => r.name === OUTDOOR;
  const wet = (r: Room): boolean => isWetRoom(r.name);
  const dry = all.filter(r => !isOut(r)).map(r => (wet(r) ? { ...r, apps: r.apps.filter(a => a.tag === 'l') } : r));
  const keep = new Set(all.filter(r => r.kitchen || wet(r) || isOut(r)).map(r => r.name));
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
  all.filter(isOut).forEach(r => {
    assemble([r]).forEach(l => lines.push({ ...l, out: true }));
  });
  const order = [...new Set(lines.map(l => l.zone ?? ''))];
  lines.sort((a, b) => order.indexOf(a.zone ?? '') - order.indexOf(b.zone ?? ''));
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
