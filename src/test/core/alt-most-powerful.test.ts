import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { defaultCfg, mkLine } from '../../core/templates';

it('из приборов «Не одновременно» в мощность идёт самый мощный', () => {
  const l = mkLine('Комната', 'power', 10, [['Обогреватель', 2000, 1], ['Кондиционер', 1700, 1]]);
  l.apps.forEach(a => { a.alt = true; });
  const a = calcAll([l], { ...defaultCfg(), ko: 1 });
  expect(a.P).toBeGreaterThanOrEqual(2000);
});
