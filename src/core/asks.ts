import type { LiveAddress } from './links';
import { isLiveAddress, readAddress } from './links';

export const ASK_PREFIX = '#z=';
export const ASK_DAYS = 30;
export const ASK_MAX = 8;
export const ASK_NOTE_MAX = 500;
export const ASK_SHOP_MAX = 60;
export const QUOTE_NOTE_MAX = 500;
export const LINE_NOTE_MAX = 160;
export const ITEMS_MAX = 400;
export const NAME_MAX = 200;
export const PRICE_MAX = 1_000_000;

export type Stock = 'have' | 'order' | 'none';
export const STOCKS: [Stock, string][] = [['have', 'Есть'], ['order', 'Под заказ'], ['none', 'Нет']];

export interface QuoteLine {
  name: string;
  price?: number;
  stock: Stock;
  note?: string;
}

export interface Quote {
  at: number;
  who: string;
  note: string;
  lines: QuoteLine[];
}

export interface PriceAsk extends LiveAddress {
  shop: string;
  note: string;
  at: number;
  till: number;
  mark: string;
  skip?: string[];
  got?: number;
  quote?: Quote;
}

export const round2 = (x: number): number => Math.round((x + Number.EPSILON) * 100) / 100;
export const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
export const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
export const fields = <T>(v: unknown): Partial<Record<keyof T, unknown>> => (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof T, unknown>>;

export const readAskHash = (hash: string): LiveAddress | null => readAddress(hash, ASK_PREFIX);

const readLine = (v: unknown): QuoteLine[] => {
  const { name, price, stock, note } = fields<QuoteLine>(v);
  const t = text(name, NAME_MAX);
  const cost = typeof price === 'number' && Number.isFinite(price) ? round2(price) : 0;
  const good = cost > 0 && cost <= PRICE_MAX;
  const about = text(note, LINE_NOTE_MAX);
  const state = STOCKS.find(([id]) => id === stock)?.[0] ?? 'have';
  if (!t || (!good && state !== 'none' && !about)) return [];
  return [{ name: t, ...(good ? { price: cost } : {}), stock: state, ...(about ? { note: about } : {}) }];
};

export function normQuote(v: unknown): Quote | null {
  const { at, who, note, lines } = fields<Quote>(v);
  if (!Array.isArray(lines) || !isTime(at)) return null;
  const seen = new Set<string>();
  const good = lines.slice(0, ITEMS_MAX).flatMap(readLine).filter(l => !seen.has(l.name) && !!seen.add(l.name));
  return good.length ? { at, who: text(who, 80), note: text(note, QUOTE_NOTE_MAX), lines: good } : null;
}

function normAsk(v: unknown): PriceAsk | null {
  const { id, key, shop, note, at, till, mark, skip, got, quote } = fields<PriceAsk>(v);
  if (!isLiveAddress(id, key) || !isTime(at) || !isTime(till)) return null;
  const names = Array.isArray(skip) ? skip.map(x => text(x, NAME_MAX)).filter(Boolean).slice(0, ITEMS_MAX) : [];
  const answer = normQuote(quote);
  return {
    id: id as string,
    key: key as string,
    shop: text(shop, ASK_SHOP_MAX) || 'Магазин',
    note: text(note, ASK_NOTE_MAX),
    at,
    till,
    mark: text(mark, 40),
    ...(names.length ? { skip: names } : {}),
    ...(isTime(got) ? { got } : {}),
    ...(answer ? { quote: answer } : {})
  };
}

export function normAsks(v: unknown): PriceAsk[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: PriceAsk[] = [];
  for (const x of v) {
    const a = normAsk(x);
    if (a && !out.some(y => y.id === a.id)) out.push(a);
    if (out.length >= ASK_MAX) break;
  }
  return out.length ? out : undefined;
}
