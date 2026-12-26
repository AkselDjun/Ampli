import { describe, expect, it } from 'vitest';
import { pickFrom } from '../../core/bestprice';
import { findOffers, indexOffers } from '../../core/shop';
import type { SpecItem } from '../../core/types';

const item = (name: string): SpecItem => ({ name, note: '', qty: '1 шт', n: 1, unit: 'шт' });
const picked = (name: string, goods: [string, number][]): string | undefined =>
  pickFrom(findOffers(item(name), indexOffers(goods.map(([n, price]) => ({ name: n, price, src: 'Магазин' })))), null)?.name;

describe('прайс, где полюса названы словом', () => {
  it('вместо трёхполюсного автомата не подставляется однополюсный', () => {
    const one = 'Автоматический выключатель однополюсный 16А C 4,5кА';
    const three = 'Автоматический выключатель 3-х полюсный 16А C 4,5кА';
    expect(picked('Автомат 3P C16', [[one, 14], [three, 32]])).toBe(three);
    expect(picked('Автомат 3P C16', [[one, 14]])).toBeUndefined();
    expect(picked('Автомат 1P C16', [['Автоматический выключатель двухполюсный 16А C 4,5кА', 12]])).toBeUndefined();
  });
});
