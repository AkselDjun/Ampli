import type { Pay, PayPart, Payment } from './paydata';
import { PART_MAX, PAYMENT_MAX } from './paydata';
import { round2 } from './format';

export type { Pay, PayPart, Payment } from './paydata';
export { normPay } from './paydata';

export type PartState = 'paid' | 'part' | 'wait';

export interface BillRow {
  id: string;
  name: string;
  share: number;
  due?: string;
  sum: number | null;
  got: number;
  state: PartState;
}

export interface Bill {
  rows: BillRow[];
  total: number | null;
  got: number;
  left: number | null;
  over: number;
  share: number;
  gap: number;
}

const cents = (v: number): number => Math.round(v * 100);

const rid = (k: string): string => k + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const defaultPay = (): Pay => ({
  plan: [['Аванс', 30], ['После черновых работ', 40], ['После сдачи', 30]].map(([name, share]) => ({ id: rid('y'), name: name as string, share: share as number })),
  got: []
});

const received = (got: readonly Payment[]): number => got.reduce((s, x) => s + (x.back ? -1 : 1) * cents(x.sum), 0);

const shares = (plan: readonly PayPart[]): number => round2(plan.reduce((s, x) => s + x.share, 0));

function split(plan: readonly PayPart[], total: number): number[] {
  const free = round2(100 - shares(plan.filter(x => x.fix !== undefined)));
  const rest = Math.max(0, cents(total) - plan.reduce((s, x) => s + cents(x.fix ?? 0), 0));
  let share = 0;
  let given = 0;
  return plan.map(x => {
    if (x.fix !== undefined) return cents(x.fix);
    share = round2(share + x.share);
    const upTo = free > 0 ? Math.round(rest * share / free) : 0;
    const sum = upTo - given;
    given = upTo;
    return sum;
  });
}

export function settle(p: Pay, total: number | null): Pay {
  if (total === null) return p;
  const sums = split(p.plan, total);
  let left = received(p.got);
  let open = false;
  const plan = p.plan.map((x, i) => {
    const { fix, ...rest } = x;
    void fix;
    if (sums[i] <= 0) return rest;
    if (open || left < sums[i]) {
      open = true;
      return rest;
    }
    left -= sums[i];
    return { ...rest, fix: sums[i] / 100 };
  });
  return { plan, got: p.got };
}

export function billOf(p: Pay, total: number | null): Bill {
  const sums = total === null ? null : split(p.plan, total);
  const got = received(p.got);
  let left = Math.max(0, got);
  const rows = p.plan.map((x, i): BillRow => {
    const sum = sums ? sums[i] : null;
    const paid = sum === null ? 0 : Math.min(sum, left);
    left -= paid;
    return {
      id: x.id, name: x.name, share: x.share, ...(x.due ? { due: x.due } : {}),
      sum: sum === null ? null : sum / 100, got: paid / 100,
      state: sum !== null && sum > 0 && paid === sum ? 'paid' : paid > 0 ? 'part' : 'wait'
    };
  });
  const all = total === null ? 0 : cents(total);
  return {
    rows,
    total,
    got: got / 100,
    left: total === null ? null : Math.max(0, all - got) / 100,
    over: total === null ? 0 : Math.max(0, got - all) / 100,
    share: shares(p.plan),
    gap: sums && sums.length ? (all - sums.reduce((s, x) => s + x, 0)) / 100 : 0
  };
}

export function addPayment(p: Pay, x: { at: string; sum: number; back?: boolean; note?: string }, total: number | null): Pay {
  if (p.got.length >= PAYMENT_MAX) return p;
  const note = x.note?.trim();
  return settle({ ...p, got: [...p.got, { id: rid('m'), at: x.at, sum: round2(x.sum), ...(x.back ? { back: true as const } : {}), ...(note ? { note } : {}) }] }, total);
}

export const dropPayment = (p: Pay, id: string, total: number | null): Pay => settle({ ...p, got: p.got.filter(x => x.id !== id) }, total);

export function setPart(p: Pay, id: string, set: { name?: string; share?: number; due?: string }, total: number | null): Pay {
  const plan = p.plan.map(x => {
    if (x.id !== id) return x;
    const { due, ...rest } = x;
    const day = set.due ?? due;
    return { ...rest, ...(set.name !== undefined ? { name: set.name } : {}), ...(set.share !== undefined && x.fix === undefined ? { share: Math.min(100, Math.max(0, round2(set.share))) } : {}), ...(day ? { due: day } : {}) };
  });
  return settle({ ...p, plan }, total);
}

export const addPart = (p: Pay, total: number | null): Pay =>
  (p.plan.length >= PART_MAX ? p : settle({ ...p, plan: [...p.plan, { id: rid('y'), name: '', share: Math.max(0, round2(100 - shares(p.plan))) }] }, total));

export const dropPart = (p: Pay, id: string, total: number | null): Pay =>
  settle({ ...p, plan: p.plan.filter(x => x.id !== id || x.fix !== undefined) }, total);

export function restToLast(p: Pay, total: number | null): Pay {
  const last = p.plan.filter(x => x.fix === undefined).pop();
  return last ? setPart(p, last.id, { share: last.share + 100 - shares(p.plan) }, total) : p;
}

export function nextDue(b: Bill): number | null {
  if (b.total === null || !b.left) return null;
  const row = b.rows.find(r => r.state !== 'paid' && r.sum);
  return row?.sum ? round2(row.sum - row.got) : b.left;
}
