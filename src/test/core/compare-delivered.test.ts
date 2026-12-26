import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { compareRows, variantCalc } from '../../core/compare';
import { deliveredAt } from '../../core/stage';
import { cfg, line, project } from '../integration/flats';

it('compares a delivered object with a variant by the same edition of the norms', () => {
  const p = project({
    cfg: cfg({ prot: 'rcd', alloc: 25 }),
    stage: 4,
    acts: { start: '2026-11-02', end: '2026-11-20', warranty: 12 },
    lines: [
      line('a', 'Свет', 'light', 9, [['Люстра', 60, 1]], { zone: 'Комната' }),
      line('b', 'Бойлер', 'power', 9, [['Водонагреватель', 2000, 1]], { zone: 'Кухня' })
    ]
  });
  const now = calcAll(p.lines, p.cfg, { at: deliveredAt(p) });
  const issues = compareRows(now, variantCalc(p, ['a'], [])).find(r => r.label === 'Групп с замечаниями');
  expect(issues?.now).toBe('0');
  expect(issues?.alt).toBe('0');
});
