import { describe, expect, it } from 'vitest';
import { cableAmps } from '../../core/why';

describe('допустимый ток кабеля в карточке группы', () => {
  it('берётся из таблицы способа прокладки с поправкой на группировку', () => {
    const one = cableAmps({ S: 2.5, three: false }, { method: 'wall', k: 1 });
    expect(one).toBeGreaterThan(16);
    expect(cableAmps({ S: 2.5, three: false }, { method: 'wall', k: 0.8 })).toBeCloseTo((one as number) * 0.8);
  });
  it('пустой без подобранного или табличного сечения', () => {
    expect(cableAmps({ S: null, three: false }, { method: 'wall', k: 1 })).toBeNull();
    expect(cableAmps({ S: 3, three: false }, { method: 'wall', k: 1 })).toBeNull();
  });
});
