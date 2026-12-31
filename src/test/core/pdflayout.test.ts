import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { A4, widthOf } from '../../core/pdf';
import type { TextStyle } from '../../core/pdf';
import { MARGIN, layout } from '../../core/pdflayout';
import type { Block, Cell } from '../../core/pdflayout';
import { bold, reg } from '../pdffaces';

interface Put { page: number; x: number; y: number; s: string; size: number; st: TextStyle }
const run = (blocks: Block[]) => {
  const puts: Put[] = [];
  const pics: { page: number; y: number; h: number }[] = [];
  let count = 0;
  layout({
    get count() { return count; },
    page: () => { count++; },
    text: (x, y, s, size, st = {}, page) => { puts.push({ page: page ?? count - 1, x, y, s, size, st }); },
    line: () => undefined,
    fill: () => undefined,
    draw: (_id, _x, y, _w, h) => { pics.push({ page: count - 1, y, h }); }
  }, reg, bold, blocks, new Map([['sig', { id: 0, w: 300, h: 100 }], ['stamp', { id: 1, w: 200, h: 200 }]]));
  return { puts, pics, count };
};
const cell = (t: string, r = false): Cell => ({ t, r });
const table = (n: number): Block => ({
  k: 'table',
  head: [[cell('Позиция'), cell('Количество', true), cell('Сумма, BYN', true)]],
  body: Array.from({ length: n }, (_, i) => [cell('Автомат номер ' + i), cell('1 шт', true), cell(i + ',00', true)]),
  foot: [[{ t: 'Итого', span: 2 }, cell('777,00', true)]]
});

describe('раскладка PDF', () => {
  it('повторяет шапку таблицы на каждой странице и сохраняет все строки по порядку', () => {
    const { puts, count } = run([table(120)]);
    expect(count).toBeGreaterThan(2);
    expect(puts.filter(p => p.s === 'Позиция').map(p => p.page)).toEqual(Array.from({ length: count }, (_, i) => i));
    expect(puts.filter(p => /^Автомат номер/.test(p.s)).map(p => p.s)).toEqual(Array.from({ length: 120 }, (_, i) => 'Автомат номер ' + i));
  });

  it('итог не остаётся один на новой странице', () => {
    for (let n = 30; n < 50; n++) {
      const { puts } = run([table(n)]);
      const total = puts.find(p => p.s === 'Итого')!;
      expect(puts.some(p => p.page === total.page && p.s === 'Автомат номер ' + (n - 1))).toBe(true);
    }
  });

  it('подпись в конце не остаётся одна на новой странице', () => {
    const sign: Block[] = [{ k: 'text', runs: [{ t: 'Работы приняты без замечаний' }] }, { k: 'row', cols: [[{ t: 'Заказчик' }], [{ t: 'Анна' }]], at: [0.5, 0.5], gap: 20 }];
    for (let n = 25; n < 60; n++) {
      const { puts } = run([table(n), ...sign]);
      const own = puts.find(p => p.s === 'Анна')!;
      expect(puts.some(p => p.page === own.page && p.s === 'Автомат номер ' + (n - 1)), 'строк: ' + n).toBe(true);
    }
  });

  it('заголовок раздела не отрывается от таблицы под ним', () => {
    for (let n = 30; n < 60; n++) {
      const lines: Block[] = Array.from({ length: n }, (_, i) => ({ k: 'text', runs: [{ t: 'строка ' + i }] }));
      const { puts } = run([...lines, { k: 'text', runs: [{ t: 'Работы' }], look: 'h2' }, table(3)]);
      expect(puts.find(p => p.s === 'Работы')!.page).toBe(puts.find(p => p.s === 'Автомат номер 0')!.page);
    }
  });

  it('подпись стоит на одной странице со своей строкой, печать и подпись нарисованы', () => {
    const { pics, puts } = run([{ k: 'row', cols: [[{ t: 'Исполнитель' }], [{ img: 'sig', h: 34 }, { img: 'stamp', h: 85 }, { t: ' Иванов И. И.' }]], at: [0.4, 0.6] }]);
    expect(pics).toHaveLength(2);
    expect(puts.map(p => p.s).join(' ')).toContain('Иванов');
  });

  it('любой текст остаётся внутри полей и не теряется', () => {
    const word = fc.string({ unit: fc.constantFrom(...'абвгдеёжз0123456789Ω≤-,.'), minLength: 1, maxLength: 60 });
    const cellOf = fc.array(word, { minLength: 1, maxLength: 6 }).map(w => w.join(' '));
    fc.assert(fc.property(fc.array(fc.tuple(cellOf, cellOf, cellOf), { minLength: 1, maxLength: 12 }), rows => {
      const { puts } = run([{ k: 'table', head: [[cell('А'), cell('Б'), cell('В', true)]], body: rows.map(r => [cell(r[0]), cell(r[1]), cell(r[2])]), foot: [] }, ...rows.map((r): Block => ({ k: 'text', runs: [{ t: r[0] }, { t: r[1], b: true }] }))]);
      for (const p of puts) {
        const w = widthOf(p.st.bold ? bold : reg, p.s, p.size);
        expect(p.x).toBeGreaterThanOrEqual(MARGIN - 0.01);
        expect(p.x + w).toBeLessThanOrEqual(A4.w - MARGIN + 0.01);
        expect(p.y).toBeLessThanOrEqual(A4.h - MARGIN + 0.01);
      }
      const all = (s: string) => s.replace(/\s/g, '').split('').sort().join('');
      expect(all(puts.filter(p => !/^Страница/.test(p.s) && !['А', 'Б', 'В'].includes(p.s)).map(p => p.s).join(''))).toBe(all(rows.map(r => r.join('') + r[0] + r[1]).join('')));
    }), { numRuns: 40 });
  });

  it('номера страниц стоят, только если страниц несколько', () => {
    expect(run([table(3)]).puts.some(p => p.s.startsWith('Страница'))).toBe(false);
    const { puts, count } = run([table(120)]);
    expect(puts.filter(p => p.s.startsWith('Страница')).map(p => p.s)).toEqual(Array.from({ length: count }, (_, i) => `Страница ${i + 1} из ${count}`));
  });
});

it('число не отрывается от своей единицы', () => {
  const { puts } = run([{ k: 'table', head: [[cell('Позиция'), cell('Примечание')]], body: [[cell('Контактор модульный 4P 16 А'), cell('управляет реле приоритета '.repeat(20))]], foot: [] }]);
  expect(puts.some(p => p.s === 'А')).toBe(false);
  expect(puts.some(p => p.s.includes('16\u00a0А'))).toBe(true);
});
