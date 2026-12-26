import { expect, it } from 'vitest';
import { cableCalc, dropCalc } from '../../core/calcs';

it('калькулятор сечения берёт для трёхфазного освещения предел 3 %, как калькулятор потери (СН 4.04.01-2019, п. 9.14)', () => {
  const r = cableCalc({ kw: 9, len: 90, kind: 'light', three: true, method: 'wall', cos: 1 });
  const d = dropCalc({ kw: 9, len: 90, S: r.S!, three: true, cos: 1, light: true });
  expect(d.limit).toBe(3);
  expect(r.limit).toBe(3);
});
