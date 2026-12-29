import { round2 } from './format';
import { dateErr } from './limits';

export interface PayPart {
  id: string;
  name: string;
  share: number;
  due?: string;
  fix?: number;
}

export interface Payment {
  id: string;
  at: string;
  sum: number;
  back?: true;
  note?: string;
}

export interface Pay {
  plan: PayPart[];
  got: Payment[];
}

export const PART_MAX = 10;
export const PAYMENT_MAX = 50;
export const PART_NAME_MAX = 60;
export const PAY_NOTE_MAX = 120;
const SUM_MAX = 10_000_000;

type Raw = Record<string, unknown>;

const num = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(max, round2(v)) : 0);

const day = (v: unknown): string => (typeof v === 'string' && !dateErr(v) ? v.trim() : '');

function each<T extends { id: string }>(v: unknown, max: number, one: (o: Raw, id: string) => T | null): T[] {
  const out: T[] = [];
  for (const x of Array.isArray(v) ? v : []) {
    const o = x && typeof x === 'object' ? x as Raw : {};
    const y = typeof o.id === 'string' && o.id && !out.some(z => z.id === o.id) ? one(o, o.id.slice(0, 64)) : null;
    if (y) out.push(y);
    if (out.length >= max) break;
  }
  return out;
}

export function normPay(v: unknown): Pay | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Raw;
  const plan = each<PayPart>(o.plan, PART_MAX, (x, id) => {
    const due = day(x.due);
    const fix = num(x.fix, SUM_MAX);
    return { id, name: typeof x.name === 'string' ? x.name.slice(0, PART_NAME_MAX) : '', share: num(x.share, 100), ...(due ? { due } : {}), ...(fix ? { fix } : {}) };
  });
  const got = each<Payment>(o.got, PAYMENT_MAX, (x, id) => {
    const at = day(x.at);
    const sum = num(x.sum, SUM_MAX);
    const note = typeof x.note === 'string' ? x.note.trim().slice(0, PAY_NOTE_MAX) : '';
    return at && sum ? { id, at, sum, ...(x.back === true ? { back: true as const } : {}), ...(note ? { note } : {}) } : null;
  });
  return plan.length || got.length ? { plan, got } : undefined;
}
