import type { Acts, Project } from './types';
import type { Deal } from './deal';
import type { Extra, Order } from './changes';
import { normDeal } from './deal';
import { normOrders, ordersAfter } from './changes';
import { STAGES, normStage } from './stage';
import type { Pay } from './paydata';
import { normPay } from './paydata';
import { ruDate, warrantyText } from './acts';
import { dfmt, plural, round2 } from './format';

export interface CabOrder {
  n: number;
  at: number;
  base: number | null;
  total: number;
  lines: string[];
  extras: Extra[];
  ok?: number;
}

export interface CabBill extends Pay {
  total: number | null;
  firm: boolean;
}

export interface Cabinet {
  stage: number;
  deal?: Deal;
  orders: CabOrder[];
  payee: string;
  pay: string[];
  bill?: CabBill;
}

export type StepState = 'done' | 'now' | 'next';

export interface CabStep {
  title: string;
  note: string;
  state: StepState;
}

export interface PayRow {
  label: string;
  sum: number;
  wait?: boolean;
}

const PAY_MAX = 6;
const PAY_LEN = 200;

export const orderOkAt = (o: Order): number | undefined => o.ok ?? (o.signs?.client ? o.signs.at ?? o.at : undefined);

export function payBase(p: Project, est: number): { total: number | null; firm: boolean } {
  const cab = cabinetOf(p, '', []);
  const total = cabPay(est, cab).agreed;
  return { total: total > 0 ? total : null, firm: !!cab.deal || cab.orders.some(o => o.ok) };
}

export function cabinetOf(p: Project, payee: string, pay: string[], est?: number): Cabinet {
  const orders = (p.orders ?? []).map(o => {
    const ok = orderOkAt(o);
    return { n: o.n, at: o.at, base: o.base, total: o.total, lines: o.lines, extras: o.extras, ...(ok ? { ok } : {}) };
  });
  return { stage: normStage(p.stage) ?? 0, ...(p.deal ? { deal: { tier: p.deal.tier, drop: p.deal.drop, total: p.deal.total, at: p.deal.at } } : {}), orders, payee: payee.slice(0, 120), pay: pay.slice(0, PAY_MAX).map(s => s.slice(0, PAY_LEN)), ...(p.pay && est !== undefined ? { bill: { plan: p.pay.plan.filter(x => x.share > 0), got: p.pay.got.map(({ note, ...x }) => { void note; return x; }), ...payBase(p, est) } } : {}) };
}

function normBill(v: unknown): CabBill | undefined {
  const pay = normPay(v);
  if (!pay) return undefined;
  const { total, firm } = v as { total?: unknown; firm?: unknown };
  return { plan: pay.plan, got: pay.got, total: typeof total === 'number' && total > 0 && total <= 10_000_000 ? round2(total) : null, firm: firm === true };
}

export function normCabinet(v: unknown): Cabinet | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  const deal = normDeal(o.deal);
  const orders = (normOrders(o.orders) ?? []).map(({ signs, ...x }) => {
    void signs;
    return x;
  });
  const pay = Array.isArray(o.pay) ? o.pay.filter((s): s is string => typeof s === 'string' && s.trim() !== '').slice(0, PAY_MAX).map(s => s.slice(0, PAY_LEN)) : [];
  const bill = normBill(o.bill);
  return {
    stage: normStage(o.stage) ?? 0,
    ...(bill ? { bill } : {}),
    ...(deal ? { deal } : {}),
    orders,
    payee: typeof o.payee === 'string' ? o.payee.slice(0, 120) : '',
    pay
  };
}

const CLIENT_STEPS: readonly { title: string; note: string }[] = [
  { title: 'Расчёт', note: 'Мастер считает щиток и смету' },
  { title: 'Смета на согласовании', note: 'Посмотрите смету и согласуйте её' },
  { title: 'Монтаж', note: 'Прокладка кабеля и сборка щитка' },
  { title: 'Приёмка', note: 'Замеры, акты и паспорт щитка' },
  { title: 'Объект сдан', note: 'Документы у вас' }
];

export function cabSteps(stage: number, acts: Acts | undefined, deal: Deal | undefined): CabStep[] {
  return STAGES.map((_, i) => {
    const base = CLIENT_STEPS[i];
    const state: StepState = i < stage ? 'done' : i === stage ? 'now' : 'next';
    let title = base.title;
    let note = base.note;
    if (i === 1 && (deal || stage > 1)) {
      title = 'Смета согласована';
      note = deal ? 'Согласована ' + dfmt(deal.at) : 'Можно начинать работы';
    }
    if (i === 2 && acts?.start) note = 'Начало работ ' + ruDate(acts.start);
    if (i === 3 && acts?.end) note = 'Окончание работ ' + ruDate(acts.end);
    if (i === 4 && stage >= 4) {
      const parts = [acts?.warranty ? 'Гарантия ' + warrantyText(acts.warranty) : '', acts?.recheck ? 'повторная проверка через ' + acts.recheck + ' ' + plural(acts.recheck, ['год', 'года', 'лет']) : ''].filter(Boolean);
      if (parts.length) note = parts.join(', ');
    }
    return { title, note, state };
  });
}

export function cabPay(estTotal: number, cab: Cabinet): { rows: PayRow[]; total: number; agreed: number } {
  const orders = ordersAfter(cab.deal, cab.orders);
  const first = orders[0]?.base ?? (cab.deal && cab.deal.total > 0 ? cab.deal.total : estTotal);
  const rows: PayRow[] = [{ label: 'Смета', sum: round2(first) }];
  let prev = first;
  let agreed = first;
  for (const o of orders) {
    const from = o.base ?? prev;
    rows.push({ label: 'Изменения №\u00a0' + o.n, sum: round2(o.total - from), ...(o.ok ? {} : { wait: true }) });
    if (o.ok) agreed = o.total;
    prev = o.total;
  }
  return { rows, total: round2(prev), agreed: round2(agreed) };
}
