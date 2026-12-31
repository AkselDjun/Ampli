import type { Project } from './types';
import { calcAll } from './calc';
import { baseTotal } from './changes';
import { stageCtx } from './todo';
import type { StageCtx } from './stage';
import { HANDOVER_STAGE, STAGES, stageNext, stageOf } from './stage';
import { recheckLabel, recheckState } from './recheck';
import { ruDate } from './acts';
import { plainText } from './roomkinds';
import { dfmt } from './format';
import { normImpact } from './normdiff';
import { waitInfo, waitLabel } from './nudge';
import { nextOf } from './partnext';

export const PROJ_FILTERS = ['all', 'work', 's0', 's1', 's2', 's3', 's4', 'due', 'norms', 'archive'] as const;
export type ProjFilter = typeof PROJ_FILTERS[number];

export const PROJ_SORTS = ['recent', 'stage', 'sum', 'name'] as const;
export type ProjSort = typeof PROJ_SORTS[number];

export const SORT_LABEL: Record<ProjSort, string> = { recent: 'Недавние', stage: 'По этапу', sum: 'По сумме', name: 'По названию' };

export interface ProjMoney {
  total: number;
  agreed: boolean;
  at?: number;
}

export interface ProjNext {
  text: string;
  tone: '' | 'warn' | 'bad';
}

export interface ProjSummary {
  work: number;
  byStage: number[];
  waiting: { n: number; total: number; since?: number; late?: number };
  agreed: { n: number; total: number };
  due: { n: number; first?: Project };
}

export const isArchived = (p: Pick<Project, 'archived'>): boolean => typeof p.archived === 'number' && p.archived > 0;

export function projMoney(p: Project): ProjMoney | null {
  if (p.deal && p.deal.total > 0) return { total: baseTotal(p) ?? p.deal.total, agreed: true };
  if (p.sent?.total && p.sent.total > 0) return { total: baseTotal(p) ?? p.sent.total, agreed: false, at: p.sent.at };
  return null;
}

const isDue = (p: Project, now: number): boolean => {
  if (p.sample) return false;
  const st = recheckState(p, now);
  return st === 'due' || st === 'soon';
};

export function matchFilter(p: Project, f: ProjFilter, now: number): boolean {
  if (f === 'archive') return isArchived(p);
  if (isArchived(p)) return false;
  if (f === 'all') return true;
  if (f === 'work') return !p.sample && stageOf(p) < STAGES.length - 1;
  if (f === 'due') return isDue(p, now);
  if (f === 'norms') return normImpact(p, now).length > 0;
  return stageOf(p) === Number(f.slice(1));
}

export function filterCounts(list: readonly Project[], now: number): Record<ProjFilter, number> {
  const out = Object.fromEntries(PROJ_FILTERS.map(f => [f, 0])) as Record<ProjFilter, number>;
  for (const p of list) for (const f of PROJ_FILTERS) if (matchFilter(p, f, now)) out[f] += 1;
  return out;
}

export function matchQuery(p: Project, q: string): boolean {
  const t = plainText(q.trim());
  if (!t) return true;
  return [p.name, p.address, p.client, p.author].some(v => plainText(v || '').includes(t));
}

const byRecent = (a: Project, b: Project): number => b.updated - a.updated;

export function sortProjects(list: readonly Project[], sort: ProjSort): Project[] {
  const xs = [...list];
  if (sort === 'name') return xs.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ru') || byRecent(a, b));
  if (sort === 'stage') return xs.sort((a, b) => stageOf(a) - stageOf(b) || byRecent(a, b));
  if (sort === 'sum') return xs.sort((a, b) => (projMoney(b)?.total ?? -1) - (projMoney(a)?.total ?? -1) || byRecent(a, b));
  return xs.sort(byRecent);
}

export function projSummary(list: readonly Project[], now: number): ProjSummary {
  const live = list.filter(p => !p.sample && !isArchived(p));
  const byStage = [0, 0, 0, 0];
  const waiting: ProjSummary['waiting'] = { n: 0, total: 0 };
  const agreed = { n: 0, total: 0 };
  const late = live.filter(p => waitInfo(p, now)?.due).length;
  if (late) waiting.late = late;
  for (const p of live) {
    const n = stageOf(p);
    if (n < byStage.length) byStage[n] += 1;
    const m = projMoney(p);
    if (n === 1 && m && !m.agreed) {
      waiting.n += 1;
      waiting.total += m.total;
      if (m.at && (waiting.since === undefined || m.at < waiting.since)) waiting.since = m.at;
    }
    if ((n === 2 || n === 3 || (n === 1 && m?.agreed)) && m) {
      agreed.n += 1;
      agreed.total += m.total;
    }
  }
  const due = live.filter(p => isDue(p, now));
  const first = [...due].sort((a, b) => (recheckState(a, now) === 'due' ? 0 : 1) - (recheckState(b, now) === 'due' ? 0 : 1))[0];
  return { work: byStage.reduce((s, x) => s + x, 0), byStage, waiting, agreed, due: first ? { n: due.length, first } : { n: 0 } };
}

const CTX = new WeakMap<Project, StageCtx>();

export function projCtx(p: Project): StageCtx {
  const hit = CTX.get(p);
  if (hit) return hit;
  const ctx = stageCtx(calcAll(p.lines, p.cfg, { weak: p.weak, floor: p.floor }));
  CTX.set(p, ctx);
  return ctx;
}

const addMonths = (iso: string, months: number): string => {
  const y0 = Number(iso.slice(0, 4));
  const m0 = Number(iso.slice(5, 7)) - 1 + months;
  const y = y0 + Math.floor(m0 / 12);
  const m = (m0 % 12) + 1;
  const d = Math.min(Number(iso.slice(8, 10)), new Date(Date.UTC(y, m, 0)).getUTCDate());
  return String(y) + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
};

export function projNext(p: Project, now: number): ProjNext {
  if (isArchived(p)) return { text: 'В архиве с ' + dfmt(p.archived as number), tone: '' };
  const n = stageOf(p);
  const st = p.sample ? 'none' : recheckState(p, now);
  if (st === 'due' || st === 'soon') return { text: recheckLabel(p, now), tone: 'warn' };
  if (n === 0 && p.part) return { text: nextOf(p.part)?.label ?? 'Добавьте помещение или щиток', tone: '' };
  if (n === 0) {
    const ctx = projCtx(p);
    return { text: stageNext(0, ctx).next, tone: ctx.live && ctx.bad ? 'bad' : '' };
  }
  if (n === 1) {
    const w = waitInfo(p, now);
    if (w) return { text: waitLabel(w), tone: w.due ? 'warn' : '' };
    return { text: p.deal ? 'Смета согласована, начинайте монтаж' : 'Ждём ответа заказчика', tone: '' };
  }
  if (n === HANDOVER_STAGE && !p.part) {
    const ctx = projCtx(p);
    return { text: stageNext(n, ctx).next, tone: ctx.bad ? 'bad' : '' };
  }
  if (n < STAGES.length - 1) return { text: STAGES[n].next, tone: '' };
  const end = p.acts?.end ?? '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(end) && p.acts?.warranty) return { text: 'Гарантия до ' + ruDate(addMonths(end, p.acts.warranty)), tone: '' };
  return { text: 'Объект сдан', tone: '' };
}
