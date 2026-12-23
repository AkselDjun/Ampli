import type { Project, Row } from './types';
import { calcAll } from './calc';
import { SN_CH2_AT, SN_CH2_DATE } from './norms';
import { STAGES, stageOf } from './stage';
import { allRows, numbered } from './boards';

export interface NormChange {
  at: number;
  date: string;
  doc: string;
  point: string;
  text: string;
}

export interface ImpactGroup {
  id: string;
  no: string;
  name: string;
  notes: string[];
}

export interface NormImpact {
  change: NormChange;
  groups: ImpactGroup[];
}

export const NORM_CHANGES: readonly NormChange[] = [
  {
    at: SN_CH2_AT,
    date: SN_CH2_DATE,
    doc: 'изменение № 2 к СН 4.04.01-2019',
    point: 'п. 14.4',
    text: 'Водонагреватели и приборы отопления любой мощности подключают неразъёмно, без вилки и розетки.'
  }
];

const RANK = { ok: 0, warn: 1, bad: 2 };

const worse = (was: Row['r'], now: Row['r']): boolean => now.notes.length > was.notes.length || RANK[now.status] > RANK[was.status];

const CACHE = new WeakMap<Project, Map<number, ImpactGroup[]>>();

function affected(p: Project, at: number): ImpactGroup[] {
  const memo = CACHE.get(p) ?? new Map<number, ImpactGroup[]>();
  CACHE.set(p, memo);
  const hit = memo.get(at);
  if (hit) return hit;
  const run = (t: number) => calcAll(p.lines, p.cfg, { weak: p.weak, floor: p.floor, at: t });
  const was = allRows(run(at - 1));
  const out: ImpactGroup[] = [];
  numbered(run(at)).forEach(({ x, no }, i) => {
    if (x.r.empty || !worse(was[i].r, x.r)) return;
    out.push({ id: x.l.id, no, name: x.l.name, notes: x.r.notes.filter(t => !was[i].r.notes.includes(t)) });
  });
  memo.set(at, out);
  return out;
}

export function normImpact(p: Project, now: number): NormImpact[] {
  if (p.sample || p.archived || stageOf(p) === STAGES.length - 1) return [];
  return NORM_CHANGES
    .filter(c => now >= c.at && p.created < c.at && (p.normsOk ?? 0) < c.at)
    .map(change => ({ change, groups: affected(p, change.at) }))
    .filter(x => x.groups.length > 0);
}
