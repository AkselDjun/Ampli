import { dateErr } from './limits';

export interface LogEntry {
  id: string;
  date: string;
  text: string;
}

export const LOG_MAX = 50;
export const LOG_TEXT_MAX = 300;

const DATE_RX = /^\d{4}-\d{2}-\d{2}$/;

function normEntry(v: unknown): LogEntry | null {
  if (!v || typeof v !== 'object') return null;
  const { id, date, text } = v as Partial<Record<keyof LogEntry, unknown>>;
  if (typeof id !== 'string' || !id || typeof date !== 'string' || !DATE_RX.test(date) || dateErr(date) || typeof text !== 'string') return null;
  const t = text.replace(/\s+/g, ' ').trim().slice(0, LOG_TEXT_MAX);
  return t ? { id: id.slice(0, 64), date, text: t } : null;
}

export function normLog(v: unknown): LogEntry[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: LogEntry[] = [];
  for (const x of v) {
    const e = normEntry(x);
    if (e && !out.some(y => y.id === e.id)) out.push(e);
    if (out.length >= LOG_MAX) break;
  }
  return out.length ? out : undefined;
}

export const logAdd = (log: LogEntry[] | undefined, e: { id?: string; date: string; text: string }): LogEntry[] | undefined =>
  normLog([...(log ?? []), { ...e, id: e.id ?? 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) }]);

export const logDrop = (log: LogEntry[] | undefined, id: string): LogEntry[] | undefined => normLog((log ?? []).filter(e => e.id !== id));
