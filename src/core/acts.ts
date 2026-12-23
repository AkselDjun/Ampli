import type { Acts, Calc } from './types';
import { cableName } from './protection';
import { fmt, plural, pn } from './format';
import { BOX_NAME } from './norms';
import { autoQty } from './labor';
import type { WorkQty } from './labor';
import { has } from './calc';
import { allCalcs, panelNo } from './boards';

export const RECHECK_MAX = 10;

export const normRecheck = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? Math.min(RECHECK_MAX, Math.max(0, Math.round(n))) : 0;
};

export const DEFAULT_ACTS: Acts = { start: '', end: '', warranty: 12 };

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

export function normActs(o: unknown): Acts {
  const x = (o && typeof o === 'object' ? o : {}) as Partial<Record<keyof Acts, unknown>>;
  const w = x.warranty === undefined ? DEFAULT_ACTS.warranty : pn(x.warranty, 0);
  const re = normRecheck(x.recheck);
  return {
    start: isDate(x.start) ? x.start : '',
    end: isDate(x.end) ? x.end : '',
    warranty: Math.min(120, Math.max(0, Math.round(isFinite(w) ? w : 0))),
    ...(re ? { recheck: re } : {})
  };
}

export const actsOf = (acts: Acts | undefined): Acts => acts ?? DEFAULT_ACTS;

export const WORK_STAGE = 2;
export const ACCEPT_STAGE = 3;

const two = (n: number): string => String(n).padStart(2, '0');

export const localDay = (ms: number): string => {
  const d = new Date(ms);
  return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
};

export function actsForStage(acts: Acts | undefined, from: number, to: number, now: number): Acts | undefined {
  const base = actsOf(acts);
  const day = localDay(now);
  const start = !base.start && from < WORK_STAGE && to >= WORK_STAGE;
  const end = !base.end && from < ACCEPT_STAGE && to >= ACCEPT_STAGE;
  if (!start && !end) return acts;
  return { ...base, ...(start ? { start: day } : {}), ...(end ? { end: day } : {}) };
}

export const ruDate = (iso: string): string => (isDate(iso) ? iso.slice(8, 10) + '.' + iso.slice(5, 7) + '.' + iso.slice(0, 4) : '');

export function actDate(acts: Acts | undefined, now = Date.now()): string {
  const x = actsOf(acts);
  if (x.end) return ruDate(x.end);
  return new Date(now).toLocaleDateString('ru-RU');
}

export interface CableRun {
  name: string;
  m: number;
  groups: string[];
}

export function cableRuns(a: Calc): CableRun[] {
  const map = new Map<string, CableRun>();
  allCalcs(a).forEach(q => {
    const own = new Map<string, number>();
    q.rows.forEach((x, i) => {
      if (x.r.empty || !x.r.In || has(x.l, 'cab')) return;
      const k = cableName(x.r);
      const run = map.get(k) ?? { name: k, m: 0, groups: [] };
      own.set(k, (own.get(k) ?? 0) + x.r.cable);
      run.groups.push(panelNo(q, 'Г' + (i + 1)));
      map.set(k, run);
    });
    own.forEach((m, k) => { (map.get(k) as CableRun).m += Math.ceil(m); });
  });
  return Array.from(map.values());
}

function boxKinds(a: Calc): string[] {
  const by = new Map<string, number>();
  allCalcs(a).forEach(x => { if (x.boxes > 0) by.set(BOX_NAME[x.c.box], (by.get(BOX_NAME[x.c.box]) ?? 0) + x.boxes); });
  return [...by].map(([name, n]) => name + ', ' + n + ' шт');
}

export function hiddenWorks(a: Calc, work?: WorkQty): string[] {
  const runs = cableRuns(a);
  const wall = a.c.method === 'wall';
  const q = { ...autoQty(a), ...work };
  const out = runs.map(r => 'прокладка кабеля ' + r.name + (wall ? ' в штробах' : ' по основанию') + (r.m > 0 ? ', ' + fmt(r.m, 0) + ' м' : '') + ' (' + r.groups.join(', ') + ')');
  const points = q.socket + q.light + q.switch;
  if (points > 0) out.push('установка монтажных коробок под розетки, выключатели и выводы светильников, ' + points + ' шт');
  boxKinds(a).forEach(t => out.push('установка распределительных коробок ' + t + ', соединения в коробках'));
  return out;
}

export function hiddenMaterials(a: Calc): string[] {
  const out = cableRuns(a).map(r => 'кабель ' + r.name + (r.m > 0 ? ', ' + fmt(r.m, 0) + ' м' : ''));
  boxKinds(a).forEach(t => out.push('коробки распределительные ' + t));
  return out;
}

export const warrantyText = (months: number): string => months + ' ' + plural(months, ['месяц', 'месяца', 'месяцев']);

export const actsSummary = (acts: Acts | undefined): string => {
  const x = actsOf(acts);
  const parts = [x.start || x.end ? [ruDate(x.start) || '…', ruDate(x.end) || '…'].join(' – ') : '', x.warranty ? 'гарантия ' + warrantyText(x.warranty) : ''].filter(Boolean);
  return parts.join(', ');
};


