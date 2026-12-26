import { describe, expect, it } from 'vitest';
import { parsePriceFile } from '../../core/pricelist';

const NAME = 'Автомат IEK ВА47-29 1P C16 4,5кА';
const read = (rows: string[]): { name: string; price: number }[] =>
  (parsePriceFile('прайс.csv', new TextEncoder().encode(rows.join('\n')).buffer as ArrayBuffer)?.offers ?? []).map(({ name, price }) => ({ name, price }));

describe('прайс магазина читается без ошибок в ценах', () => {
  it('«руб.» и «р.» после цены не меняют её', () => {
    expect.soft(read(['Наименование;Цена', NAME + ';12,50 руб.'])).toEqual([{ name: NAME, price: 12.5 }]);
    expect.soft(read(['Наименование;Цена', NAME + ';1 234,50 р.'])).toEqual([{ name: NAME, price: 1234.5 }]);
    expect.soft(read(['Наименование;Цена', NAME + ';12.50 руб.'])).toEqual([{ name: NAME, price: 12.5 }]);
    expect.soft(read(['Наименование;Цена', NAME + ';12 руб. 5 коп.'])).toEqual([{ name: NAME, price: 12.05 }]);
    expect.soft(read(['Наименование;Цена', NAME + ';0,05 руб./шт.'])).toEqual([{ name: NAME, price: 0.05 }]);
  });
});
