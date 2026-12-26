import { describe, expect, it } from 'vitest';
import { newExtra } from '../../core/changes';
import { projectTotals } from '../../core/totals';
import { calcAll } from '../../core/calc';
import { cur, init, reducer } from '../../store/reducer';
import type { Action } from '../../store/reducer';
import { PROJECTS } from '../integration/flats';

const extrasSum = (s: ReturnType<typeof init>): number => {
  const p = cur(s);
  return projectTotals(calcAll(p.lines, p.cfg, p), p, {}, {}).extras;
};

describe('Записанные изменения к смете', () => {
  it('двадцать первая запись не теряет дополнительные работы и их сумму', () => {
    const start = { ...PROJECTS.flat(), stage: 2 };
    const steps: Action[] = Array.from({ length: 21 }, (_, i) => [
      { t: 'extraAdd', items: [{ ...newExtra('Работа ' + (i + 1)), price: 100 }] },
      { t: 'orderAdd', total: 1000 + 100 * (i + 1) }
    ] as Action[]).flat();
    const s = steps.reduce(reducer, init({ cur: start.id, list: [start] }));
    expect(extrasSum(s)).toBe(2100);
  });
});
