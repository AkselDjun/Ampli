import { describe, expect, it } from 'vitest';
import type { SpecItem } from '../../core/types';
import type { AskPage, PriceAsk, Quote } from '../../core/priceask';
import {
  ASK_MAX, askItems, askMark, askTable, askText, askUrl, buyText, compareAsks, normAsks, normQuote, packAsk, packQuote, pickPrices, quotePrice, quoteState, readAskHash, splitColumn, unpackAsk, unpackQuote
} from '../../core/priceask';

const spec = (name: string, n: number | null, unit = 'шт'): SpecItem => ({ name, qty: n === null ? 'по месту' : n + ' ' + unit, note: '', n, unit });
const ID = 'A'.repeat(22);
const KEY = 'B'.repeat(22);
const items = askItems([spec('Автомат 1P C16', 5), spec('Кабель 3×2,5', 120, 'м'), spec('Щиток 24 модуля', 1), spec('Дюбели', null)]);
const quote = (lines: Quote['lines'], more: Partial<Quote> = {}): Quote => ({ at: 9, who: '', note: '', lines, ...more });
const ask = (shop: string, q?: Quote): PriceAsk => ({ id: ID, key: KEY, shop, note: '', at: 1, till: 2, mark: 'm', ...(q ? { quote: q } : {}) });
const page: AskPage = { items, shop: 'Электросила', from: { name: 'ИП Петров П. П.', phone: '+375 29 123-45-67', email: '' }, city: 'Минск', note: 'Нужно к пятнице', at: 7 };

describe('состав заявки', () => {
  it('берёт позиции с количеством и «по месту», но не нулевые и не снятые', () => {
    const list = askItems([spec('А', 2), spec('Б', 0), spec('В', null), spec('Г', 1)], ['Г']);
    expect(list.map(x => x.name)).toEqual(['А', 'В']);
  });

  it('складывает одинаковые позиции, чтобы цена спрашивалась один раз', () => {
    expect(askItems([spec('А', 2), spec('А', 3), spec('А', 4, 'м')])).toEqual([{ name: 'А', qty: '5 шт', n: 5, unit: 'шт' }]);
  });

  it('открывается только по полному адресу', () => {
    expect(readAskHash('#z=' + ID + '.' + KEY)).toEqual({ id: ID, key: KEY });
    expect(readAskHash('#z=' + ID)).toBeNull();
    expect(readAskHash('#v=' + ID + '.' + KEY)).toBeNull();
    expect(askUrl({ id: ID, key: KEY }, 'https://x.by/#shop')).toBe('https://x.by/#z=' + ID + '.' + KEY);
  });

  it('проходит упаковку без потерь', () => {
    expect(unpackAsk(packAsk(page))).toEqual(page);
  });

  it('мусор вместо заявки не открывается, а чужие поля обрезаются', () => {
    expect(unpackAsk('мусор')).toBeNull();
    expect(unpackAsk(packAsk({ ...page, items: [] }))).toBeNull();
    const big = unpackAsk(packAsk({ ...page, note: 'я'.repeat(5000), items: [...items, { name: '', qty: '', n: 1, unit: '' }] }));
    expect(big?.note.length).toBe(500);
    expect(big?.items.length).toBe(items.length);
  });

  it('отпечаток меняется вместе с составом и не зависит от времени', () => {
    expect(askMark(page)).toBe(askMark({ ...page, at: 99 }));
    expect(askMark(page)).not.toBe(askMark({ ...page, items: items.slice(1) }));
    expect(askMark(page)).not.toBe(askMark({ ...page, note: '' }));
  });

  it('текст для менеджера называет число позиций и не раскрывает объект', () => {
    expect(askText(page, 'https://x.by/#z=1')).toBe('Здравствуйте! Прошу цены и наличие по 4 позициям для щитка. Нужно к пятнице. Впишите их по ссылке, регистрация не нужна: https://x.by/#z=1');
  });

  it('список копируется колонками для Excel и 1С', () => {
    expect(askTable(items).split('\n')).toEqual(['№\tНаименование\tКоличество\tЕд.', '1\tАвтомат 1P C16\t5\tшт', '2\tКабель 3×2,5\t120\tм', '3\tЩиток 24 модуля\t1\tшт', '4\tДюбели\tпо месту\tшт']);
  });

  it('чужой список не вставляет в Excel формулы', () => {
    const [, row] = askTable([{ name: '=HYPERLINK("http://x")', qty: '+1', n: null, unit: '@шт' }]).split('\n');
    expect(row.split('\t').slice(1)).toEqual(['\'=HYPERLINK("http://x")', '\'+1', '\'@шт']);
  });
});

describe('ответ магазина', () => {
  it('цена понимает запятую, пробелы и валюту', () => {
    expect(quotePrice('5,42')).toBe(5.42);
    expect(quotePrice(' 1 250.5 ')).toBe(1250.5);
    expect(quotePrice('12,40 BYN')).toBe(12.4);
    expect(quotePrice('12,40 руб.')).toBe(12.4);
    for (const bad of ['', '0', '-3', 'нет', '1,2,3', '1000001']) expect(quotePrice(bad)).toBeNull();
    expect(quotePrice('0,333')).toBe(0.33);
  });

  it('колонка из таблицы раскладывается по строкам, одно значение остаётся в поле', () => {
    expect(splitColumn('6,70\n5,42\n\n46\n')).toEqual(['6,70', '5,42', '', '46']);
    expect(splitColumn('6,70\r\n5,42')).toEqual(['6,70', '5,42']);
    expect(splitColumn('Автомат\t5\t6,70\nКабель\t120\t5,42')).toEqual(['6,70', '5,42']);
    expect(splitColumn('6,70')).toBeNull();
    expect(splitColumn('6,70\n')).toBeNull();
  });

  it('проходит упаковку, лишнее отбрасывается', () => {
    const q = quote([{ name: 'Автомат 1P C16', price: 6.7, stock: 'have' }, { name: 'Щиток 24 модуля', stock: 'none', note: 'Есть на 36' }], { who: 'Анна', note: 'Доставка завтра' });
    expect(unpackQuote(packQuote(q))).toEqual(q);
    expect(unpackQuote('{}')).toBeNull();
    expect(unpackQuote(packAsk({ items, shop: 'Мир света', from: { name: '', phone: '', email: '' }, city: '', note: '', at: 1 }))).toBeNull();
    expect(normQuote({ at: 1, lines: [{ name: 'А', price: -1, stock: 'have' }, { name: 'Б', price: 2, stock: 'что-то' }, { name: 'Б', price: 9, stock: 'have' }, null] })).toEqual({ at: 1, who: '', note: '', lines: [{ name: 'Б', price: 2, stock: 'have' }] });
    expect(normQuote({ at: 1, lines: [] })).toBeNull();
  });

  it('сводка считает сумму только по позициям с ценой и количеством', () => {
    const s = quoteState(items, quote([{ name: 'Автомат 1P C16', price: 6.7, stock: 'have' }, { name: 'Кабель 3×2,5', price: 5.42, stock: 'order' }, { name: 'Щиток 24 модуля', price: 90, stock: 'none' }, { name: 'Дюбели', price: 3, stock: 'have' }]));
    expect(s).toEqual({ priced: 3, count: 4, total: 683.9 });
  });
});

describe('сравнение магазинов', () => {
  const a = ask('А', quote([{ name: 'Автомат 1P C16', price: 6.7, stock: 'have' }, { name: 'Кабель 3×2,5', price: 5.42, stock: 'have' }, { name: 'Щиток 24 модуля', price: 90, stock: 'have' }]));
  const b = ask('Б', quote([{ name: 'Автомат 1P C16', price: 7, stock: 'have' }, { name: 'Кабель 3×2,5', price: 5, stock: 'order' }, { name: 'Щиток 24 модуля', stock: 'none', note: 'Есть на 36' }]));
  const c = compareAsks(items, [a, ask('молчит'), b]);

  it('в сравнение идут только ответившие, самая низкая цена отмечена', () => {
    expect(c.shops.map(x => x.ask.shop)).toEqual(['А', 'Б']);
    expect(c.rows.map(r => r.best)).toEqual([0, 1, 0, -1]);
    expect(c.rows[2].cells[1]).toEqual({ name: 'Щиток 24 модуля', stock: 'none', note: 'Есть на 36' });
  });

  it('суммы сопоставимы: отдельно итог магазина и итог по общим позициям', () => {
    expect(c.shops.map(x => x.total)).toEqual([773.9, 635]);
    expect(c.common).toBe(2);
    expect(c.shops.map(x => x.common)).toEqual([683.9, 635]);
    expect(c.best).toEqual({ priced: 3, count: 4, total: 723.5 });
  });

  it('при равной цене выбирается то, что есть в наличии', () => {
    const line = (stock: 'have' | 'order') => quote([{ name: 'Автомат 1P C16', price: 6, stock }]);
    expect(compareAsks(items, [ask('А', line('order')), ask('Б', line('have'))]).rows[0].best).toBe(1);
  });

  it('цены в смету берутся у одного магазина или самые низкие', () => {
    expect(pickPrices(c, 'best')).toEqual({ 'Автомат 1P C16': 6.7, 'Кабель 3×2,5': 5, 'Щиток 24 модуля': 90 });
    expect(pickPrices(c, 1)).toEqual({ 'Автомат 1P C16': 7, 'Кабель 3×2,5': 5 });
  });

  it('текст заказа перечисляет, что взять, с количеством и ценой', () => {
    expect(buyText(c, 1, 'best')).toBe('Здравствуйте! По вашим ценам беру:\n1. Кабель 3×2,5, 120 м по 5,00 BYN\n\nИтого 600,00 BYN.');
    expect(buyText(c, 0, 0)).toContain('3. Щиток 24 модуля, 1 шт по 90,00 BYN');
    expect(buyText(compareAsks(items, [ask('Б', quote([{ name: 'Щиток 24 модуля', stock: 'none' }]))]), 0, 0)).toBe('');
  });
});

describe('заявки в проекте', () => {
  it('восстанавливаются без битых записей и не больше предела', () => {
    const good = { ...ask('А', quote([{ name: 'Кабель', price: 5, stock: 'have' }])), got: 2, skip: ['Дюбели'] };
    expect(normAsks([good, { ...good }, { shop: 'без адреса' }, null])).toEqual([good]);
    expect(normAsks([])).toBeUndefined();
    expect(normAsks('x')).toBeUndefined();
    const many = Array.from({ length: ASK_MAX + 3 }, (_, i) => ({ ...ask('М' + i), id: String(i).padStart(22, '0') }));
    expect(normAsks(many)?.length).toBe(ASK_MAX);
  });

  it('пустое название магазина получает номер', () => {
    expect(normAsks([ask('  ')])?.[0].shop).toBe('Магазин');
  });
});
