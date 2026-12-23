import { fs, plural } from './format';
import type { SpecItem } from './types';
import type { Attrs, Kind } from './partname';
import { fold, fromBrand, isSure, matches, norm, packOf, parseAttrs, setBrand, takesBrand } from './partname';
import { refPrice } from './refprices';

export { BRANDS, matches, norm, parseAttrs } from './partname';
export type { Attrs, Kind } from './partname';

export interface Offer {
  name: string;
  price: number;
  src: string;
  url?: string;
}

export { OWN_SHOPS_MAX, SHOPS, normShops, ownShop, shopSite } from './market';
import type { Shop } from './market';
export type { Shop };

export interface Found extends Offer {
  pack: number;
  whole: number;
  doubt?: 'price' | 'name' | 'coil';
}

interface Entry {
  offer: Offer;
  got: Attrs;
  words: string;
}

export interface OfferIndex {
  all: Entry[];
  kinds: Map<Kind, Entry[]>;
}

const searchable = (s: string): string => fold(norm(s)).replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)\s+(?=(?:a|ma|ka|mm|m|p|mod[a-zа-я]*)(?![a-zа-я]))/g, '$1');

export function indexOffers(offers: readonly Offer[]): OfferIndex {
  const all = offers.filter(o => o.price > 0).map(offer => ({ offer, got: parseAttrs(offer.name), words: ' ' + searchable(offer.name) }));
  const kinds = new Map<Kind, Entry[]>();
  all.forEach(e => {
    const had = kinds.get(e.got.kind);
    if (had) had.push(e);
    else kinds.set(e.got.kind, [e]);
  });
  return { all, kinds };
}

export function unitPrice(item: SpecItem, offer: Offer): Found {
  const pack = packOf(offer.name, item.unit);
  const ref = refPrice(item.name);
  const one = Math.round((offer.price / pack) * 100) / 100;
  const split = pack > 1 && ref !== null && one > 0 && Math.abs(Math.log(offer.price / ref)) > Math.abs(Math.log(offer.price / pack / ref));
  return { ...offer, price: split ? one : offer.price, pack: split ? pack : 1, whole: offer.price };
}

const PRICED: ReadonlySet<Kind> = new Set<Kind>(['breaker', 'rcbo', 'rcd', 'cable', 'wire', 'sip', 'contactor']);
const ODD_LOW = 0.3;
const ODD_HIGH = 4;
export const COIL_MIN = 20;

export const packsOf = (item: SpecItem, o: Found): number => (o.pack > 1 ? Math.max(1, Math.ceil((item.n ?? 1) / o.pack - 1e-9)) : 1);

export function buyCost(item: SpecItem, o: Found): number {
  const n = item.n ?? 1;
  return n > 0 ? (o.pack > 1 ? packsOf(item, o) * o.whole : n * o.price) : 0;
}

function wantOf(item: SpecItem): Attrs {
  const want = parseAttrs(item.name);
  if (want.kind === 'bus') {
    const sizes = [...item.note.matchAll(/(\d+)\s?отв/g)].map(m => Number(m[1]));
    if (sizes.length) want.holes = Math.max(...sizes);
  }
  return want;
}

function doubtOf(item: SpecItem, want: Attrs, got: Attrs, o: Found): Found['doubt'] {
  const ref = PRICED.has(want.kind) ? refPrice(item.name) : null;
  if (ref !== null && (o.price < ref * ODD_LOW || o.price > ref * ODD_HIGH)) return 'price';
  if (!isSure(want, got)) return 'name';
  return item.unit === 'м' && o.pack > 1 && o.pack < COIL_MIN && o.pack < (item.n ?? 0) ? 'coil' : undefined;
}

export function findOffers(item: SpecItem, index: OfferIndex, like = ''): Found[] {
  const want = wantOf(item);
  const own = setBrand(item);
  const first = own || !takesBrand(want.kind) ? '' : like;
  const rank = (o: Found): number => (o.doubt === 'price' ? 4 : 0) + (o.doubt ? 2 : 0) + (first && !fromBrand(o.name, first) ? 1 : 0);
  return (index.kinds.get(want.kind) ?? [])
    .filter(e => matches(want, e.got) && (!own || fromBrand(e.offer.name, own)))
    .map(e => {
      const o = unitPrice(item, e.offer);
      const doubt = doubtOf(item, want, e.got, o);
      return doubt ? { ...o, doubt } : o;
    })
    .sort((a, b) => rank(a) - rank(b) || buyCost(item, a) - buyCost(item, b) || a.price - b.price);
}

export const bestOffers = (item: SpecItem, offers: Offer[]): Offer[] =>
  findOffers(item, indexOffers(offers)).map(({ name, price, src }) => ({ name, price, src }));

export const LOOKUP_MAX = 20;

const STEM = 5;

function hits(word: string, e: Entry): boolean {
  const curve = word.match(/^([bcd])(\d{1,3})$/);
  if (curve) return e.got.amp === Number(curve[2]) && e.got.curve === curve[1].toUpperCase();
  if (!/^\d/.test(word)) return e.words.includes(word.length > STEM ? word.slice(0, Math.max(STEM, word.length - 3)) : word);
  for (let at = e.words.indexOf(word); at >= 0; at = e.words.indexOf(word, at + 1)) {
    if (!/[\d.]/.test(e.words[at - 1]) && !/\d/.test(e.words[at + word.length] ?? '')) return true;
  }
  return false;
}

export function lookUp(item: SpecItem, query: string, index: OfferIndex): Found[] {
  const words = searchable(query).split(/[\s,;()]+/).filter(w => w.length > 1 || /\d/.test(w));
  if (!words.length) return [];
  const need = Math.ceil(words.length * 0.6);
  return index.all
    .map(e => ({ e, n: words.filter(w => hits(w, e)).length }))
    .filter(x => x.n >= need)
    .sort((a, b) => b.n - a.n || a.e.offer.price - b.e.offer.price)
    .slice(0, LOOKUP_MAX)
    .map(x => unitPrice(item, x.e.offer));
}

const PART_GROUPS = ['Щиток и аппараты', 'Кабель и провод', 'Монтаж', 'Ввод в дом и заземление', 'Слаботочка', 'Тёплый пол', 'Прочее'] as const;

export type PartGroup = (typeof PART_GROUPS)[number];

const GROUP_OF: Partial<Record<Kind, PartGroup>> = {
  breaker: 'Щиток и аппараты', rcbo: 'Щиток и аппараты', rcd: 'Щиток и аппараты', spd: 'Щиток и аппараты', relay: 'Щиток и аппараты', contactor: 'Щиток и аппараты', board: 'Щиток и аппараты', bus: 'Щиток и аппараты', comb: 'Щиток и аппараты',
  cable: 'Кабель и провод', wire: 'Кабель и провод',
  ferrule: 'Монтаж', tube: 'Монтаж', duct: 'Монтаж', box: 'Монтаж',
  sip: 'Ввод в дом и заземление', utp: 'Слаботочка', coax: 'Слаботочка'
};

const GROUP_WORDS: [RegExp, PartGroup][] = [
  [/тепл|пленк|терморегулятор|датчика пола|нагреват/, 'Тёплый пол'],
  [/сип|pen|заземл|полоса стальн/, 'Ввод в дом и заземление'],
  [/слаботоч|rj45|tv|коммутатор|кспв|домофон|компьютерн/, 'Слаботочка'],
  [/реле|автомат/, 'Щиток и аппараты'],
  [/кабель/, 'Кабель и провод']
];

export function partGroup(name: string): PartGroup {
  const s = norm(name);
  const named = GROUP_WORDS.slice(0, 3).find(([re]) => re.test(s));
  const kind = GROUP_OF[parseAttrs(name).kind];
  if (named && (!kind || /тепл|датчика пола|главная заземляющая|слаботоч/.test(s))) return named[1];
  return kind ?? GROUP_WORDS.find(([re]) => re.test(s))?.[1] ?? 'Прочее';
}

export function byGroup<T extends { item: SpecItem }>(rows: readonly T[]): { group: PartGroup; rows: T[] }[] {
  return PART_GROUPS.map(group => ({ group, rows: rows.filter(r => partGroup(r.item.name) === group) })).filter(g => g.rows.length > 0);
}

const polesText = (w: Attrs): string => w.poles + 'P' + (w.neutral ? '+N' : '');

function baseQuery(name: string, w: Attrs): string {
  const type = w.type ? ' тип ' + w.type : '';
  const icu = w.icu ? ' ' + fs(w.icu) + ' кА' : '';
  if (w.kind === 'cable') return (w.brand ?? 'ВВГнг-LS') + ' ' + w.cores + 'х' + String(w.sect).replace('.', ',');
  if (w.kind === 'board') return 'Щиток встраиваемый ' + w.modules + ' ' + plural(w.modules, ['модуль', 'модуля', 'модулей']);
  if (w.kind === 'bus' && !/главная/i.test(name)) return w.bus === 'pe' ? 'Шина PE заземления на DIN-рейку' : 'Шина N нулевая на DIN-рейку';
  if (w.arc) return (w.kind === 'rcbo' ? 'УЗДП с дифавтоматом ' : 'УЗДП с автоматом ') + w.curve + w.amp + (w.ma ? ' ' + w.ma + ' мА' : '') + type + icu;
  if (w.kind === 'breaker') return 'Автоматический выключатель ' + polesText(w) + ' ' + w.curve + w.amp + icu;
  if (w.kind === 'rcbo') return 'Дифавтомат ' + polesText(w) + ' ' + w.curve + w.amp + (w.ma ? ' ' + w.ma + ' мА' : '') + type + icu;
  if (w.kind === 'rcd') return 'УЗО ' + (w.poles ? polesText(w) + ' ' : '') + w.amp + 'А ' + w.ma + ' мА' + type + (w.sel ? ' селективное' : '');
  if (w.kind === 'comb') return 'Шина соединительная гребёнка ' + w.poles + 'P' + (w.amp ? ' ' + w.amp + 'А' : '');
  if (w.kind === 'ferrule') return 'Наконечник НШВИ ' + fs(w.sect) + ' мм²';
  if (w.kind === 'wire') return 'Провод ПуГВ ' + fs(w.sect) + ' мм²' + (w.color ? ' ' + w.color : '');
  if (w.kind === 'tube') return 'Труба гофрированная ПВХ' + (w.size ? ' ' + w.size + ' мм' : '');
  if (w.kind === 'duct') return 'Кабель-канал' + (w.size ? ' ' + w.size.replace('x', '×') + ' мм' : '');
  if (w.kind === 'spd') return 'УЗИП тип ' + (w.spd12 ? '1+2' : '2') + (w.poles ? ' ' + polesText(w) : '');
  if (w.kind === 'relay') return 'Реле контроля напряжения' + (w.amp ? ' ' + w.amp + 'А' : '');
  return name;
}

export function shopQuery(item: SpecItem, like = ''): string {
  const w = parseAttrs(item.name);
  const brand = setBrand(item) || (takesBrand(w.kind) ? like : '');
  return baseQuery(item.name, w) + (brand ? ' ' + brand : '');
}

export function searchUrl(q: string, shop?: Shop, city = '', part = ''): string {
  if (shop?.find && (!shop.kinds || shop.kinds.includes(parseAttrs(part).kind))) return shop.find + encodeURIComponent(q);
  const text = shop ? q + ' site:' + shop.site : q + ' купить ' + (city.trim() || 'Беларусь');
  return 'https://www.google.com/search?q=' + encodeURIComponent(text);
}

export function orderText(items: readonly SpecItem[]): string {
  const list = items.filter(x => x.n === null || x.n > 0);
  if (!list.length) return '';
  return ['Здравствуйте! Прошу собрать заказ:', ...list.map((x, i) => (i + 1) + '. ' + x.name + ' — ' + (x.qty.trim() || 'по месту')), '', 'Всего позиций: ' + list.length + '.'].join('\n');
}
