import type { Line, Region } from './types';
import type { Walls } from './walls';
import type { TplKey } from './templates';
import { TPL_NAME, contentFor } from './templates';
import { calcAll } from './calc';
import { buildSpec, estimate } from './spec';
import { autoQty, grandTotal, laborEstimate } from './labor';
import { REF_AT, priceBook } from './refprices';
import { regionOf } from './market';
import { wallOf } from './walls';
import { fmt } from './format';

export type QuoteTpl = Exclude<TplKey, 'blank'>;

export interface QuoteIn {
  house: boolean;
  rooms: number;
  area: number;
  elec: boolean;
  walls: Walls;
  demolish: boolean;
  region: Region;
}

export interface Quote {
  tpl: QuoteTpl;
  area: number;
  materials: number;
  works: number;
  total: number;
  lo: number;
  hi: number;
  points: number;
}

export const QUOTE_AREA: Record<QuoteTpl, number> = { studio: 30, k1: 42, k2: 60, k3: 80, house: 120 };

export const QUOTE_LO = 0.85;
export const QUOTE_HI = 1.2;

const AREA_MAX = 1000;

export function quoteTpl(house: boolean, rooms: number): QuoteTpl {
  if (house) return 'house';
  const n = Number.isFinite(rooms) ? Math.round(rooms) : 2;
  if (n <= 0) return 'studio';
  if (n === 1) return 'k1';
  if (n === 2) return 'k2';
  return 'k3';
}

const areaOf = (i: QuoteIn, tpl: QuoteTpl): number =>
  Number.isFinite(i.area) && i.area > 0 ? Math.min(AREA_MAX, i.area) : QUOTE_AREA[tpl];

function scaled(lines: Line[], s: number): Line[] {
  const by = (v: unknown): number => Math.max(1, Math.round(Number(v) * s));
  return lines.map(l => ({
    ...l,
    len: by(l.len),
    ...(l.sockets !== undefined ? { sockets: by(l.sockets) } : {}),
    apps: l.type === 'light' ? l.apps.map(a => (Number(a.n) > 1 ? { ...a, n: by(a.n) } : a)) : l.apps
  }));
}

const down = (x: number): number => Math.floor(x / 50) * 50;
const up = (x: number): number => Math.ceil(x / 50) * 50;

export function quote(i: QuoteIn, at: number = Date.now()): Quote {
  const tpl = quoteTpl(i.house, i.rooms);
  const area = areaOf(i, tpl);
  const s = Math.min(3, Math.max(0.5, area / QUOTE_AREA[tpl]));
  const content = contentFor(tpl, i.elec);
  const a = calcAll(scaled(content.lines, s), { ...content.cfg, walls: i.walls }, { at });
  const spec = buildSpec(a);
  const book = priceBook(spec.map(x => x.name), {}, {}, { ref: true, region: i.region }, '');
  const materials = estimate(spec, book.prices).total;
  const auto = autoQty(a);
  const sw = Math.max(2, Math.round(auto.light / 2));
  const points = auto.socket + auto.light + sw;
  const le = laborEstimate(a, { switch: sw, ...(i.demolish ? { demolish: points } : {}) }, book.labor);
  const total = grandTotal(materials, le.total);
  return { tpl, area, materials, works: le.total, total, lo: down(total * QUOTE_LO), hi: up(total * QUOTE_HI), points };
}

export function quoteText(i: QuoteIn, q: Quote): string {
  const what = [TPL_NAME[q.tpl], fmt(q.area, 0) + ' м²', 'стены: ' + wallOf(i.walls).name.toLowerCase()];
  if (i.demolish) what.push('с демонтажом старой проводки');
  return [
    'Предварительная стоимость электромонтажа: ' + what.join(', ') + '.',
    'Материалы и работы: от ' + fmt(q.lo, 0) + ' до ' + fmt(q.hi, 0) + ' BYN.',
    'Цены на ' + REF_AT + ', ' + (i.region === 'minsk' ? regionOf(i.region).name : regionOf(i.region).name.toLowerCase()) + '. Точная смета после осмотра объекта и расчёта щитка.'
  ].join('\n');
}
