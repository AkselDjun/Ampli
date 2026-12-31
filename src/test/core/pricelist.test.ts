import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { buildXlsx } from '../../core/export';
import { decodeText, gridToOffers, MAX_CELLS, MAX_COLS, MAX_FILE, PriceTooBig, parseCsv, parsePrice, parsePriceFile, parseXlsx } from '../../core/pricelist';

const buf = (s: string): ArrayBuffer => strToU8(s).buffer.slice(0) as ArrayBuffer;

describe('parsePrice', () => {
  it('reads common price formats', () => {
    expect(parsePrice('12,50')).toBe(12.5);
    expect(parsePrice('1 250,00 BYN')).toBe(1250);
    expect(parsePrice('1.250,75')).toBe(1250.75);
    expect(parsePrice('1,250.75')).toBe(1250.75);
    expect(parsePrice('12.5')).toBe(12.5);
  });
  it('rejects empty, zero and absurd values', () => {
    expect(parsePrice('')).toBeNull();
    expect(parsePrice('нет')).toBeNull();
    expect(parsePrice('0')).toBeNull();
    expect(parsePrice('99999999999')).toBeNull();
  });
});

describe('parseCsv', () => {
  it('detects semicolons, tabs and commas', () => {
    expect(parseCsv('a;b\n1;2')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseCsv('a,b\n1,2')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('handles quotes, escaped quotes, CRLF and blank lines', () => {
    expect(parseCsv('n;p\r\n"Авто; мат ""X""";5\r\n\r\n')).toEqual([['n', 'p'], ['Авто; мат "X"', '5']]);
  });
  it('keeps the last row without a trailing newline and a lone CR as a break', () => {
    expect(parseCsv('a;b\r1;2')).toEqual([['a', 'b'], ['1', '2']]);
  });
});

describe('decodeText', () => {
  it('reads UTF-8 with a BOM', () => {
    expect(decodeText(buf('﻿Цена'))).toBe('Цена');
  });
  it('falls back to windows-1251', () => {
    const bytes = new Uint8Array([0xd6, 0xe5, 0xed, 0xe0]);
    expect(decodeText(bytes.buffer.slice(0) as ArrayBuffer)).toBe('Цена');
  });
});

describe('gridToOffers', () => {
  it('finds columns by their headers anywhere in the first rows', () => {
    const g = [['Прайс-лист'], ['Артикул', 'Наименование', 'Цена, BYN'], ['1', 'Автомат 1P C16', '6,2'], ['2', 'Пусто', ''], ['3', '', '5']];
    const r = gridToOffers(g, 'А');
    expect(r.headerFound).toBe(true);
    expect(r.offers).toEqual([{ name: 'Автомат 1P C16', price: 6.2, src: 'А' }]);
    expect(r.skipped).toBe(2);
  });
  it('guesses the columns when there is no header', () => {
    const g = [['Автомат 1P C16', '6,2'], ['Автомат 1P C20', '7,1'], ['ВВГнг 3х2,5', '2,1']];
    const r = gridToOffers(g, 'Б');
    expect(r.headerFound).toBe(false);
    expect(r.offers.map(o => o.price)).toEqual([6.2, 7.1, 2.1]);
  });
  it('returns nothing when no price column exists', () => {
    const r = gridToOffers([['просто'], ['текст']], 'В');
    expect(r.offers).toEqual([]);
  });
});

describe('parseXlsx', () => {
  const table = { name: 'Прайс', head: ['Наименование', 'Цена'], rows: [['Автомат 1P C16', 6.2], ['ВВГнг 3×2,5', 2.1]], widths: [30, 10] };
  it('reads inline strings and numbers from a generated workbook', () => {
    const grid = parseXlsx(buildXlsx([table]).buffer.slice(0) as ArrayBuffer);
    expect(grid).toEqual([['Наименование', 'Цена'], ['Автомат 1P C16', '6.2'], ['ВВГнг 3×2,5', '2.1']]);
  });
  it('reads shared strings, rich text and sparse cells', () => {
    const files = {
      'xl/sharedStrings.xml': strToU8('<sst><si><t>Наименование</t></si><si><r><t>Авто</t></r><r><t>мат</t></r></si><si><t>Цена</t></si></sst>'),
      'xl/worksheets/sheet1.xml': strToU8('<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>2</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="C2"><v>5</v></c></row><row r="3"><c r="A3"/></row></sheetData></worksheet>')
    };
    const grid = parseXlsx(zipSync(files).buffer.slice(0) as ArrayBuffer);
    expect(grid).toEqual([['Наименование', '', 'Цена'], ['Автомат', '', '5']]);
  });
  it('uses the first sheet in numeric order', () => {
    const files = {
      'xl/worksheets/sheet10.xml': strToU8('<worksheet><sheetData><row><c><v>10</v></c></row></sheetData></worksheet>'),
      'xl/worksheets/sheet2.xml': strToU8('<worksheet><sheetData><row><c><v>2</v></c></row></sheetData></worksheet>')
    };
    expect(parseXlsx(zipSync(files).buffer.slice(0) as ArrayBuffer)).toEqual([['2']]);
  });
  const sheet = (rows: string) => zipSync({ 'xl/worksheets/sheet1.xml': strToU8('<worksheet><sheetData>' + rows + '</sheetData></worksheet>') }).buffer.slice(0) as ArrayBuffer;
  it('refuses a far column reference instead of building a huge row', () => {
    const t = performance.now();
    expect(() => parseXlsx(sheet('<row r="1"><c r="ZZZZZZ1" t="inlineStr"><is><t>Кабель</t></is></c></row>'))).toThrow(PriceTooBig);
    expect(performance.now() - t).toBeLessThan(2000);
    expect(MAX_COLS).toBe(256);
    expect(parseXlsx(sheet('<row r="1"><c r="IV1"><v>7</v></c></row>'))?.[0]).toHaveLength(MAX_COLS);
    expect(() => parseXlsx(sheet('<row r="1"><c r="IW1"><v>7</v></c></row>'))).toThrow(PriceTooBig);
  });
  it('refuses a sheet with too many cells in total', () => {
    const row = '<row><c r="IV1"><v>1</v></c></row>';
    const rows = Math.floor(MAX_CELLS / MAX_COLS) + 1;
    expect(() => parseXlsx(sheet(row.repeat(rows)))).toThrow(PriceTooBig);
    expect(() => parsePriceFile('p.xlsx', sheet(row.repeat(rows)))).toThrow(PriceTooBig);
    expect(parseXlsx(sheet(row.repeat(rows - 1)))).toHaveLength(rows - 1);
  });
  it('returns null for broken or empty archives', () => {
    expect(parseXlsx(buf('не zip'))).toBeNull();
    expect(parseXlsx(zipSync({ 'a.txt': strToU8('x') }).buffer.slice(0) as ArrayBuffer)).toBeNull();
  });
});

describe('прайс, сохранённый из русского Excel', () => {
  const list = (text: string) => parsePriceFile('opt.csv', buf(text))?.offers.map(o => [o.name, o.price]);

  it('не принимает запятые в ценах и названиях за разделитель колонок', () => {
    expect(list('Наименование;Ед.;Цена\nУЗО 2P 40А 30мА, тип A;шт;44,30\nКабель ВВГнг(А)-LS 3х2,5, бухта 100 м, ГОСТ;м;6,08\nРеле напряжения 63А, 2 мод, с дисплеем;шт;61,45\n'))
      .toEqual([['УЗО 2P 40А 30мА, тип A', 44.3], ['Кабель ВВГнг(А)-LS 3х2,5, бухта 100 м, ГОСТ', 6.08], ['Реле напряжения 63А, 2 мод, с дисплеем', 61.45]]);
    expect(list('Прайс на декабрь, Минск, розница\nНаименование\tЦена\nКабель 3х2,5, ГОСТ, бухта\t6,08\n')).toEqual([['Кабель 3х2,5, ГОСТ, бухта', 6.08]]);
  });

  it('по-прежнему читает прайс с запятыми между колонками', () => {
    expect(list('Наименование,Цена\n"Кабель; 3х2,5",6.08\nАвтомат C16,"6,20"\n')).toEqual([['Кабель; 3х2,5', 6.08], ['Автомат C16', 6.2]]);
  });
});

describe('parsePriceFile', () => {
  it('parses csv and xlsx files and names the source without the extension', () => {
    const r = parsePriceFile('opt.csv', buf('Наименование;Цена\nАвтомат 1P C16;6,2\n'));
    expect(r!.offers[0]).toEqual({ name: 'Автомат 1P C16', price: 6.2, src: 'opt' });
    const x = parsePriceFile('Прайс.XLSX', buildXlsx([{ name: 'Прайс', head: ['Наименование', 'Цена'], rows: [['Шина N', 3]], widths: [20, 8] }]).buffer.slice(0) as ArrayBuffer);
    expect(x!.offers[0].price).toBe(3);
  });
  it('refuses old .xls, huge files and files without prices', () => {
    expect(parsePriceFile('a.xls', buf('x'))).toBeNull();
    expect(parsePriceFile('a.csv', new ArrayBuffer(MAX_FILE + 1))).toBeNull();
    expect(parsePriceFile('a.csv', buf('просто;текст\nещё;строка'))).toBeNull();
    expect(parsePriceFile('a.xlsx', buf('битый'))).toBeNull();
  });
});
