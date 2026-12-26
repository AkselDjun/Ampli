import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { cfg, line } from '../integration/flats';

it('does not take a welding machine for an electric stove', () => {
  const a = calcAll([line('a', 'Мастерская', 'power', 12, [['Сварочный аппарат', 5000, 1]], { zone: 'Мастерская' })], cfg());
  const r = a.rows[0].r;
  expect(r.In).toBeLessThan(32);
  expect([...r.notes, ...r.tips].filter(t => /электроплит/i.test(t))).toEqual([]);
});
