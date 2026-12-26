import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { defaultCfg, mkLine } from '../../core/templates';

it('«Станция зарядная» узнаётся как зарядка электромобиля (руководство, «Зарядка электромобиля»)', () => {
  const r = calcAll([mkLine('Гараж', 'power', 10, [['Станция зарядная', 11000, 1]])], { ...defaultCfg(), ko: 1 }).rows[0].r;
  expect(r.rcdA).toBe(true);
  expect(r.notes.join(' ')).toContain('трёхфазная');
});
