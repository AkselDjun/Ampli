import type { Project } from '../../core/types';
import { baseTotal } from '../../core/changes';
import { fmt } from '../../core/format';
import { SENT_STAGE, stageOf } from '../../core/stage';

export const signed = (v: number): string => (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v), 2) + ' BYN';

export const hasChanges = (p: Project): boolean => !!((stageOf(p) >= SENT_STAGE && p.sent) || p.extras?.length || p.orders?.length);

export const changesDiff = (p: Project, total: number): string => {
  const base = baseTotal(p);
  return base !== null && total > 0 ? signed(total - base) : 'нет суммы';
};
