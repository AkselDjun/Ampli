import { dateErr } from './limits';

export const VISIT_KINDS = ['measure', 'rough', 'panel', 'handover', 'own'] as const;
export type VisitKind = typeof VISIT_KINDS[number];

export interface Visit {
  id: string;
  kind: VisitKind;
  day: string;
  time?: string;
  name?: string;
  note?: string;
  done?: true;
}

export const VISIT_MAX = 20;
export const VISIT_NAME_MAX = 60;
export const VISIT_NOTE_MAX = 200;

export const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function normVisits(v: unknown): Visit[] | undefined {
  const out: Visit[] = [];
  for (const x of Array.isArray(v) ? v : []) {
    const o = x && typeof x === 'object' ? x as Record<string, unknown> : {};
    const id = typeof o.id === 'string' ? o.id.slice(0, 64) : '';
    const kind = VISIT_KINDS.find(k => k === o.kind);
    const day = typeof o.day === 'string' ? o.day.trim() : '';
    if (!id || !kind || !day || dateErr(day) || out.some(y => y.id === id)) continue;
    const name = kind === 'own' ? text(o.name, VISIT_NAME_MAX) : '';
    const note = text(o.note, VISIT_NOTE_MAX);
    out.push({ id, kind, day, ...(isTime(o.time) ? { time: o.time } : {}), ...(name ? { name } : {}), ...(note ? { note } : {}), ...(o.done === true ? { done: true as const } : {}) });
    if (out.length >= VISIT_MAX) break;
  }
  return out.length ? out : undefined;
}
