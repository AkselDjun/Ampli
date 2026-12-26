import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { parsePriceFile } from '../../core/pricelist';

const NAME = 'Автомат IEK ВА47-29 1P C16 4,5кА';
const read = (rows: string[]): { name: string; price: number }[] =>
  (parsePriceFile('прайс.csv', new TextEncoder().encode(rows.join('\n')).buffer as ArrayBuffer)?.offers ?? []).map(({ name, price }) => ({ name, price }));

describe('прайс магазина читается без ошибок в ценах', () => {
  it('«руб.» и «р.» после цены не меняют её', () => {
    expect(read(['Наименование;Цена', NAME + ';12,50 руб.'])).toEqual([{ name: NAME, price: 12.5 }]);
    expect(read(['Наименование;Цена', NAME + ';1 234,50 р.'])).toEqual([{ name: NAME, price: 1234.5 }]);
    expect(read(['Наименование;Цена', NAME + ';12.50 руб.'])).toEqual([{ name: NAME, price: 12.5 }]);
  });

  it('колонка «Код товара» перед «Наименованием» не принимается за название', () => {
    expect(read(['Код товара;Наименование;Цена', '1001;' + NAME + ';6,70'])).toEqual([{ name: NAME, price: 6.7 }]);
    expect(read(['Товарная группа;Наименование;Цена', 'Автоматы;' + NAME + ';6,70'])).toEqual([{ name: NAME, price: 6.7 }]);
  });

  it('в прайсе без шапки артикул не становится ценой', () => {
    expect(read(['1001;' + NAME + ';6,70', '1002;' + NAME + ' б/у;7,10'])).toEqual([{ name: NAME, price: 6.7 }, { name: NAME + ' б/у', price: 7.1 }]);
  });

  it('число 0,07 из книги Excel (7.0000000000000007E-2) не превращается в 7', () => {
    const text = (at: string, t: string): string => '<c r="' + at + '" t="inlineStr"><is><t>' + t + '</t></is></c>';
    const book = zipSync({ 'xl/worksheets/sheet1.xml': strToU8('<worksheet><sheetData><row r="1">' + text('A1', 'Наименование') + text('B1', 'Цена') + '</row><row r="2">' + text('A2', 'Наконечник НШВИ 2,5-8') + '<c r="B2"><v>7.0000000000000007E-2</v></c></row></sheetData></worksheet>') });
    expect(parsePriceFile('прайс.xlsx', book.buffer.slice(0) as ArrayBuffer)?.offers.map(o => o.price)).toEqual([0.07]);
  });
});
