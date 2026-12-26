import type { SpecItem } from './types';
import type { LiveAddress } from './links';
import type { Master } from './panelpass';
import type { PriceAsk, Quote, QuoteLine } from './asks';
import { ASK_NOTE_MAX, ASK_PREFIX, ASK_SHOP_MAX, ITEMS_MAX, NAME_MAX, PRICE_MAX, fields, isTime, normQuote, round2, text } from './asks';
import { addressUrl, liveMark } from './live';
import { fmt, fmtQty, plural } from './format';
import { packJson, unpackJson } from './share';

export * from './asks';

const QTY_MAX = 60;

export interface AskItem {
  name: string;
  qty: string;
  n: number | null;
  unit: string;
}

export interface AskPage {
  items: AskItem[];
  shop: string;
  from: Master;
  city: string;
  note: string;
  at: number;
}

export const askUrl = (l: LiveAddress, base: string): string => addressUrl(l, ASK_PREFIX, base);

const ON_SITE = 'по месту';
const MORE = ' и ещё ' + ON_SITE;

export function askItems(spec: readonly SpecItem[], skip: readonly string[] = []): AskItem[] {
  const out = new Map<string, AskItem>();
  for (const { name, qty, n, unit } of spec) {
    if (skip.includes(name) || (n !== null && n <= 0)) continue;
    const was = out.get(name);
    if (!was) out.set(name, { name, qty: qty.trim() || ON_SITE, n, unit });
    else if (n !== null && (was.n === null || was.unit === unit)) {
      const sum = (was.n ?? 0) + n;
      const more = was.n === null || was.qty.endsWith(MORE);
      out.set(name, { ...was, n: sum, unit, qty: fmtQty(sum) + ' ' + unit + (more ? MORE : '') });
    } else if (n === null && was.n !== null && !was.qty.endsWith(MORE)) out.set(name, { ...was, qty: was.qty + MORE });
  }
  return [...out.values()];
}

const readItem = (v: unknown): AskItem[] => {
  const { name, qty, n, unit } = fields<AskItem>(v);
  const t = text(name, NAME_MAX);
  return t ? [{ name: t, qty: text(qty, QTY_MAX), n: typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null, unit: text(unit, 12) }] : [];
};

export const packAsk = (x: AskPage): string => packJson({ k: 'ask', ...x });

export function unpackAsk(data: string): AskPage | null {
  try {
    const o = unpackJson(data) as Partial<Record<'k' | keyof AskPage, unknown>> | null;
    const items = o?.k === 'ask' && Array.isArray(o.items) ? o.items.slice(0, ITEMS_MAX).flatMap(readItem) : [];
    if (!o || !items.length) return null;
    const from = fields<Master>(o.from);
    return {
      items,
      shop: text(o.shop, ASK_SHOP_MAX),
      from: { name: text(from.name, 120), phone: text(from.phone, 80), email: text(from.email, 80) },
      city: text(o.city, 60),
      note: text(o.note, ASK_NOTE_MAX),
      at: isTime(o.at) ? o.at : 0
    };
  } catch (e) {
    void e;
    return null;
  }
}

export const askMark = (x: AskPage): string => liveMark(JSON.stringify([x.items, x.shop, x.from, x.city, x.note]));

const dot = (s: string): string => (/[.!?]$/.test(s) ? s : s + '.');

export function askText(x: Pick<AskPage, 'items' | 'note'>, url: string): string {
  const n = x.items.length;
  return ['Здравствуйте! Прошу цены и наличие по ' + n + ' ' + plural(n, ['позиции', 'позициям', 'позициям']) + ' для щитка.', x.note.trim() && dot(x.note.trim()), 'Впишите их по ссылке, регистрация не нужна: ' + url].filter(Boolean).join(' ');
}

const plain = (s: string): string => (/^\s*[=+\-@]/.test(s) ? "'" + s : s);

export const askTable = (items: readonly AskItem[]): string =>
  ['№\tНаименование\tКоличество\tЕд.', ...items.map((x, i) => [i + 1, plain(x.name), x.n === null ? plain(x.qty) || 'по месту' : fmtQty(x.n), plain(x.unit)].join('\t'))].join('\n');

export function quotePrice(raw: string): number | null {
  const t = raw.replace(/[\s\u00a0\u202f]/g, '').replace(/(?:byn|бел\.?руб\.?|руб\.?|р\.?)$/i, '').replace(',', '.');
  if (!/^\d+(?:\.\d*)?$/.test(t)) return null;
  const x = round2(Number(t));
  return x > 0 && x <= PRICE_MAX ? x : null;
}

const COLUMN_HEAD = /^[^\d]*(?:цен|стоим|сумм|price|byn|руб)[^\d]*$/i;

export function splitColumn(raw: string): string[] | null {
  const lines = raw.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
  if (lines.length < 2) return null;
  const cells = lines.map(l => (l.split('\t').pop() ?? '').trim());
  return COLUMN_HEAD.test(cells[0]) ? cells.slice(1) : cells;
}

export const packQuote = (q: Quote): string => packJson({ k: 'quote', ...q });

export function unpackQuote(data: string): Quote | null {
  try {
    const o = unpackJson(data) as { k?: unknown } | null;
    return o?.k === 'quote' ? normQuote(o) : null;
  } catch (e) {
    void e;
    return null;
  }
}

export interface QuoteState {
  priced: number;
  count: number;
  total: number;
}

const priceOf = (l: QuoteLine | null | undefined): number | null => (l && l.stock !== 'none' && l.price ? l.price : null);
const cost = (x: AskItem, price: number | null): number => (price === null || x.n === null ? 0 : round2(price * x.n));
const add = (list: number[]): number => round2(list.reduce((s, x) => s + x, 0));

export function quoteState(items: readonly AskItem[], q: Quote): QuoteState {
  const prices = items.map(x => priceOf(q.lines.find(l => l.name === x.name)));
  return { priced: prices.filter(x => x !== null).length, count: items.length, total: add(items.map((x, i) => cost(x, prices[i]))) };
}

export interface CompareRow {
  item: AskItem;
  cells: (QuoteLine | null)[];
  best: number;
}

export interface CompareShop extends QuoteState {
  ask: PriceAsk;
  common: number;
}

export interface Compare {
  rows: CompareRow[];
  shops: CompareShop[];
  common: number;
  best: QuoteState;
}

function cheapest(cells: (QuoteLine | null)[]): number {
  let best = -1;
  cells.forEach((c, i) => {
    const price = priceOf(c);
    if (price === null) return;
    const lead = best < 0 ? null : cells[best];
    const was = priceOf(lead);
    if (was === null || price < was || (price === was && c?.stock === 'have' && lead?.stock !== 'have')) best = i;
  });
  return best;
}

export function compareAsks(items: readonly AskItem[], asks: readonly PriceAsk[]): Compare {
  const live = asks.flatMap(ask => (ask.quote ? [{ ask, quote: ask.quote }] : []));
  const rows = items.map(item => {
    const cells = live.map(({ quote }) => quote.lines.find(l => l.name === item.name) ?? null);
    return { item, cells, best: cheapest(cells) };
  });
  const shared = rows.filter(r => r.item.n !== null && r.cells.length > 0 && r.cells.every(c => priceOf(c) !== null));
  const won = rows.filter(r => r.best >= 0);
  return {
    rows,
    shops: live.map(({ ask, quote }, i) => ({ ask, ...quoteState(items, quote), common: add(shared.map(r => cost(r.item, priceOf(r.cells[i])))) })),
    common: shared.length,
    best: { priced: won.length, count: rows.length, total: add(won.map(r => cost(r.item, priceOf(r.cells[r.best])))) }
  };
}

export type Choice = number | 'best';

const chosen = (r: CompareRow, by: Choice): number => (by === 'best' ? r.best : by);

export function pickPrices(c: Compare, by: Choice): Record<string, number> {
  return Object.fromEntries(c.rows.flatMap(r => {
    const price = priceOf(r.cells[chosen(r, by)]);
    return price === null ? [] : [[r.item.name, price] as const];
  }));
}

export function buyText(c: Compare, shop: number, by: Choice): string {
  const rows = c.rows.filter(r => chosen(r, by) === shop && priceOf(r.cells[shop]) !== null);
  if (!rows.length) return '';
  const money = (x: number): string => fmt(x, 2) + ' BYN';
  const list = rows.map((r, i) => (i + 1) + '. ' + r.item.name + ', ' + r.item.qty + ' по ' + money(priceOf(r.cells[shop]) ?? 0));
  return ['Здравствуйте! По вашим ценам беру:', ...list, '', 'Итого ' + money(add(rows.map(r => cost(r.item, priceOf(r.cells[shop]))))) + '.'].join('\n');
}
