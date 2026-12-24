import { describe, expect, it } from 'vitest';
import type { PlanPoint } from '../../core/planpoints';
import { blankLevel } from '../../core/floorplan';
import { itemText, labelSpots, planItems, planTotals } from '../../core/planlist';

const pt = (id: string, k: PlanPoint['k'], more: Partial<PlanPoint> = {}): PlanPoint => ({ id, k, line: 'g', x: 1, y: 1, ...more });
const lv = (...pts: PlanPoint[]) => ({ ...blankLevel('a', 'Этаж 1', 10, 8), pts });

describe('точки плана для печати', () => {
  it('собирает одинаковые точки группы вместе по виду и высоте', () => {
    const items = planItems(lv(pt('1', 's', { t: 'Чайник' }), pt('2', 's', { n: 3 }), pt('3', 's', { h: 1100, t: 'Вытяжка' }), pt('4', 'w'), pt('5', 's', { line: 'x' })), 'g');
    expect(items).toEqual([
      { k: 's', pts: 2, n: 4, h: 300, labels: ['Чайник'] },
      { k: 's', pts: 1, n: 1, h: 1100, labels: ['Вытяжка'] },
      { k: 'w', pts: 1, n: 1, h: 900, labels: [] }
    ]);
  });

  it('называет точки словами с высотой и подписями', () => {
    expect(itemText({ k: 's', pts: 2, n: 4, h: 300, labels: ['Чайник'] })).toBe('4 розетки в 2 рамках, 30 см от пола (Чайник)');
    expect(itemText({ k: 's', pts: 1, n: 1, h: 1100, labels: [] })).toBe('розетка, 110 см от пола');
    expect(itemText({ k: 'l', pts: 1, n: 6, h: null, labels: [] })).toBe('6 светильников, на потолке');
    expect(itemText({ k: 'w', pts: 3, n: 3, h: 900, labels: [] })).toBe('3 выключателя, 90 см от пола');
    expect(itemText({ k: 'o', pts: 1, n: 1, h: 0, labels: ['Варочная панель'] })).toBe('вывод кабеля, у пола (Варочная панель)');
  });

  it('считает точки этажа', () => {
    expect(planTotals(lv(pt('1', 's', { n: 2 }), pt('2', 'w'), pt('3', 'l', { n: 4 }), pt('4', 'o')))).toBe('розеток 2, выключателей 1, светильников 4, выводов 1');
    expect(planTotals(lv())).toBe('');
  });

  it('ставит номер под значком, а в тесном ряду сбоку, чтобы номера и значки не накладывались', () => {
    const box = (i: number, list: { x: number; y: number; text: string }[]) => {
      const q = labelSpots(list, 30, 19, 1000, 700)[i];
      const w = list[i].text.length * 19 * 0.6;
      const left = q.at === 'middle' ? q.x - w / 2 : q.at === 'start' ? q.x : q.x - w;
      return { l: left, r: left + w, t: q.y - 14, b: q.y };
    };
    const one = [{ x: 500, y: 300, text: 'Г1' }];
    expect(labelSpots(one, 30, 19, 1000, 700)[0]).toMatchObject({ x: 500, at: 'middle' });
    const row = [0, 1, 2, 3, 4, 5].map(i => ({ x: 500, y: 200 + i * 36, text: i % 2 ? 'Г5 ×2' : 'Г6' }));
    row.forEach((_, i) => {
      const b = box(i, row);
      row.forEach((o, j) => {
        if (i !== j) expect(b.l < o.x + 15 && b.r > o.x - 15 && b.t < o.y + 15 && b.b > o.y - 15).toBe(false);
        const c = box(j, row);
        if (i !== j) expect(b.l < c.r && b.r > c.l && b.t < c.b && b.b > c.t).toBe(false);
      });
    });
    const edge = [{ x: 988, y: 300, text: 'Г1 ×2' }, { x: 988, y: 330, text: 'Г2' }];
    edge.forEach((_, i) => expect(box(i, edge).r).toBeLessThanOrEqual(1000));
  });
});
