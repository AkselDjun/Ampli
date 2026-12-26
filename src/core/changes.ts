import type { Project, Row } from './types';
import type { Sent, SentNow } from './sent';
import type { WorkKey } from './labor';
import { WORKS, unitQty } from './labor';
import { IN_CABLE } from './norms';
import { isWalls, wallOf } from './walls';
import type { Signs } from './signs';
import { FACTS, factsOf, lineChanges, removedSince } from './sent';
import type { FactKey } from './sent';
import type { Deal } from './deal';
import { normSigns } from './signs';
import { pn, round2 } from './format';
import { rowNos } from './boards';

export interface Extra {
  id: string;
  name: string;
  qty: number;
  unit: string;
  price: number | null;
  src?: string;
}

export interface Order {
  n: number;
  at: number;
  base: number | null;
  total: number;
  lines: string[];
  extras: Extra[];
  signs?: Signs;
  ok?: number;
}

export const EXTRA_MAX = 30;
export const ORDER_MAX = 20;
const GONE = 'группа удалена';
const NAME_MAX = 120;
const UNIT_MAX = 12;
const SRC_MAX = 220;
const LINE_MAX = 300;
const LINES_MAX = 200;
const QTY_MAX = 100_000;
const MONEY_MAX = 10_000_000;

export const xid = (): string => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const newExtra = (name = ''): Extra => ({ id: xid(), name: name.slice(0, NAME_MAX), qty: 1, unit: 'шт', price: null });

export const extraSum = (e: Extra): number => (e.price === null ? 0 : round2(e.qty * e.price));

export const extrasTotal = (list: readonly Extra[] | undefined): number => round2((list ?? []).reduce((s, e) => s + extraSum(e), 0));

export const extrasOf = (p: Pick<Project, 'extras' | 'orders'>): Extra[] => [...(p.orders ?? []).flatMap(o => o.extras), ...(p.extras ?? [])];

export const EXTRA_NAME = 'Дополнительная работа';

export const billExtras = (p: Pick<Project, 'extras' | 'orders'>): Extra[] =>
  extrasOf(p).filter(e => e.qty > 0 && (e.name.trim() || e.price !== null)).map(e => (e.name.trim() ? e : { ...e, name: EXTRA_NAME }));

const money = (v: unknown): number | null => {
  const n = pn(v, NaN);
  return Number.isFinite(n) && n >= 0 && (typeof v === 'number' || typeof v === 'string') && String(v).trim() !== '' ? Math.min(MONEY_MAX, round2(n)) : null;
};

const when = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 8.64e15 ? v : 0);

function normExtra(v: unknown): Extra | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.id !== 'string' || !o.id) return null;
  const q = pn(o.qty, NaN);
  const unit = typeof o.unit === 'string' && o.unit.trim() ? o.unit.trim().slice(0, UNIT_MAX) : 'шт';
  return {
    id: o.id.slice(0, 64),
    name: typeof o.name === 'string' ? o.name.slice(0, NAME_MAX) : '',
    qty: Number.isFinite(q) && q >= 0 ? Math.min(QTY_MAX, round2(q)) : 1,
    unit,
    price: money(o.price),
    ...(typeof o.src === 'string' && o.src ? { src: o.src.slice(0, SRC_MAX) } : {})
  };
}

export function normExtras(v: unknown, max = EXTRA_MAX): Extra[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: Extra[] = [];
  for (const x of v) {
    const e = normExtra(x);
    if (e && !out.some(y => y.id === e.id)) out.push(e);
    if (out.length >= max) break;
  }
  return out.length ? out : undefined;
}

const docLine = (s: string): string => (s.endsWith(': ' + GONE) ? s : s.replace(/^(\d\d) (?=.*: )/, (_all, n: string) => 'Г' + Number(n) + ' '));

export function normOrders(v: unknown): Order[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: Order[] = [];
  for (const x of v) {
    if (!x || typeof x !== 'object' || Array.isArray(x)) continue;
    const o = x as Record<string, unknown>;
    const n = typeof o.n === 'number' && Number.isInteger(o.n) && o.n > 0 ? o.n : 0;
    const at = when(o.at);
    const total = money(o.total);
    if (!n || !at || total === null) continue;
    const lines = Array.isArray(o.lines) ? o.lines.filter((s): s is string => typeof s === 'string').map(s => (s === OLD_RECOUNT ? RECOUNT : docLine(s).slice(0, LINE_MAX))).slice(0, LINES_MAX) : [];
    const signs = normSigns(o.signs);
    const ok = when(o.ok);
    out.push({ n, at, base: money(o.base), total, lines, extras: normExtras(o.extras) ?? [], ...(signs ? { signs } : {}), ...(ok ? { ok } : {}) });
    if (out.length >= ORDER_MAX) break;
  }
  return out.length ? out : undefined;
}

const RECOUNT = 'Пересчитана сумма: цены или количество';
const OLD_RECOUNT = 'Пересчитана сумма: цены, наценка или количество';

const low = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

const FACT_NAME: Record<FactKey, string> = {
  supply: 'Ввод', method: 'Прокладка', prot: 'Защита групп', grpCable: 'Кабель групп', inCable: 'Кабель ввода', vr: 'Реле напряжения', spd: 'УЗИП', afdd: 'УЗДП', walls: 'Стены', haveBox: 'Корпус щитка', haveIn: 'Вводной автомат'
};

const YES: Record<string, string> = { on: 'есть', off: 'нет' };
const HAVE: Record<string, string> = { on: 'уже стоит', off: 'новый' };
const FACT_VALUE: Record<FactKey, Record<string, string>> = {
  supply: { 1: '1 фаза', 3: '3 фазы' },
  method: { wall: 'скрытая', open: 'открытая' },
  prot: { rcd: 'УЗО на помещение', rcbo: 'дифавтоматы' },
  grpCable: IN_CABLE,
  inCable: IN_CABLE,
  vr: YES,
  spd: YES,
  afdd: { off: 'нет', sock: 'на розетках', all: 'на всех группах' },
  walls: {},
  haveBox: HAVE,
  haveIn: HAVE
};

const factText = (k: FactKey, v: string): string => (k === 'walls' && isWalls(v) ? wallOf(v).name : FACT_VALUE[k][v] ?? v);

function projectChanges(sent: Sent, now: SentNow): string[] {
  const out: string[] = [];
  const cur = factsOf(now.c);
  for (const k of FACTS) {
    const was = sent.cfg?.[k];
    if (was !== undefined && was !== cur[k]) out.push(FACT_NAME[k] + ': ' + factText(k, was) + ' → ' + factText(k, cur[k]));
  }
  const work = sent.work;
  if (work) {
    const qty = (key: WorkKey, unit: string, from: SentNow['work']): string => (from?.[key] === undefined ? 'по проекту' : unitQty(from[key], unit));
    for (const w of WORKS) if (work[w.key] !== now.work?.[w.key]) out.push(w.name + ': ' + qty(w.key, w.unit, work) + ' → ' + qty(w.key, w.unit, now.work));
  }
  return out;
}

export function changeList(sent: Sent | undefined, rows: readonly Row[], now?: SentNow, doc = false): string[] {
  if (!sent) return [];
  const by = new Map(sent.lines.map(x => [x.id, x]));
  const out: string[] = [];
  const nos = rowNos(rows, doc);
  rows.forEach((x, i) => {
    const ch = lineChanges(by.get(x.l.id), x);
    if (ch.length) out.push(nos[i] + ' ' + (x.l.name || 'Группа') + ': ' + ch.map(low).join(', '));
  });
  for (const name of removedSince(sent, rows)) out.push((name || 'Группа') + ': ' + GONE);
  if (now) out.push(...projectChanges(sent, now));
  return out;
}

export const ordersAfter = <T extends Pick<Order, 'at'>>(deal: Pick<Deal, 'at' | 'total'> | undefined, orders: readonly T[]): T[] =>
  orders.filter(o => !deal || !(deal.total > 0) || o.at >= deal.at);

export function baseTotal(p: Pick<Project, 'orders' | 'deal' | 'sent'>): number | null {
  const last = ordersAfter(p.deal, p.orders ?? []).pop();
  if (last) return last.total;
  if (p.deal && p.deal.total > 0) return p.deal.total;
  return p.sent?.total ?? null;
}

export const sumMoved = (base: number | null, total: number): boolean => base !== null && total > 0 && Math.abs(total - base) >= 0.01;

export function makeOrder(p: Project, rows: readonly Row[], total: number, at: number, now?: SentNow): Order {
  const last = p.orders?.[p.orders.length - 1];
  const base = baseTotal(p);
  const lines = changeList(p.sent, rows, now, true);
  const extras = p.extras ?? [];
  if (!lines.length && !extras.length && sumMoved(base, total)) lines.push(RECOUNT);
  return { n: (last?.n ?? 0) + 1, at, base, total: round2(total), lines, extras };
}
