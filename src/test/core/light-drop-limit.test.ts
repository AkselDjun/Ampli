import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { defaultCfg, mkLine } from '../../core/templates';

it('потеря до щитка и в группе света вместе больше 3 % это нарушение (СН 4.04.01-2019, п. 9.14)', () => {
  const l = mkLine('Свет', 'light', 20, [['Светильник', 1000, 1]]);
  const a = calcAll([l], { ...defaultCfg(), feeder: 2.8 });
  const r = a.rows[0].r;
  const total = a.c.feeder + r.drop;
  expect(total <= 3 + 1e-9 || r.status === 'bad', 'от ВРУ до светильника ' + total.toFixed(2) + ' %, статус ' + r.status).toBe(true);
});
