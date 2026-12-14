import { describe, expect, it } from 'vitest';
import { EXTRA_MAX, ORDER_MAX, baseTotal, changeList, extraSum, extrasOf, extrasTotal, makeOrder, newExtra, normExtras, normOrders } from '../../core/changes';
import { projectTotals } from '../../core/totals';
import { normSent, snapshot } from '../../core/sent';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import type { Project, Row } from '../../core/types';

const row = (id: string, name: string, pd: number, In: number, len: number): Row => ({
  l: { id, name, zone: 'Кухня', len } as Row['l'],
  r: { pd, In, S: 2.5, curve: 'C' } as Row['r']
});

const proj = (o: Partial<Project> = {}): Project => ({ ...newProject(sample(), 'Объект'), ...o });

describe('extra works', () => {
  it('sums quantity by price and skips rows without a price', () => {
    expect(extraSum({ id: 'a', name: 'Перенос розетки', qty: 2, unit: 'шт', price: 15 })).toBe(30);
    expect(extraSum({ id: 'a', name: 'Перенос розетки', qty: 2, unit: 'шт', price: null })).toBe(0);
    expect(extrasTotal([{ id: 'a', name: 'x', qty: 1.5, unit: 'м', price: 3.33 }, { id: 'b', name: 'y', qty: 1, unit: 'шт', price: 10 }])).toBe(15);
  });

  it('creates an empty row ready to fill in', () => {
    const e = newExtra('Перенос розетки');
    expect(e).toMatchObject({ name: 'Перенос розетки', qty: 1, unit: 'шт', price: null });
    expect(e.id).toBeTruthy();
  });

  it('cleans rows from a file', () => {
    expect(normExtras('x')).toBeUndefined();
    expect(normExtras([])).toBeUndefined();
    const list = normExtras([{ id: 'a', name: 'x'.repeat(300), qty: '2,5', unit: 'м', price: -4 }, { id: 'b', name: '', qty: 1 }, 5]);
    expect(list).toHaveLength(2);
    expect(list![0]).toEqual({ id: 'a', name: 'x'.repeat(120), qty: 2.5, unit: 'м', price: null });
    expect(list![1]).toMatchObject({ id: 'b', name: '', qty: 1, unit: 'шт', price: null });
    expect(normExtras(Array.from({ length: 50 }, (_, i) => ({ id: 'e' + i, name: 'x', qty: 1 })))).toHaveLength(EXTRA_MAX);
  });
});

describe('changes since the estimate', () => {
  const rows = [row('a', 'Плита', 7000, 32, 8), row('b', 'Розетки', 2000, 16, 18)];

  it('names changed, added and removed groups with their numbers', () => {
    const sent = snapshot(rows, 1);
    const now = [row('a', 'Плита', 7000, 40, 8), row('c', 'Свет', 300, 10, 12)];
    expect(changeList(sent, now)).toEqual([
      '01 Плита: автомат C32 → C40',
      '02 Свет: группа добавлена после отправки',
      'Розетки: группа удалена'
    ]);
  });

  it('is empty without a snapshot or changes', () => {
    expect(changeList(undefined, rows)).toEqual([]);
    expect(changeList(snapshot(rows, 1), rows)).toEqual([]);
  });
});

describe('totals with extra works', () => {
  it('adds agreed and pending extra works to works', () => {
    const p = proj();
    const a = calcAll(p.lines, p.cfg);
    const plain = projectTotals(a, p, {}, { cable: 3 });
    const withX = projectTotals(a, { ...p, extras: [{ id: 'a', name: 'x', qty: 2, unit: 'шт', price: 10 }], orders: [{ n: 1, at: 1, base: null, total: 0, lines: [], extras: [{ id: 'b', name: 'y', qty: 1, unit: 'шт', price: 5 }] }] }, {}, { cable: 3 });
    expect(withX.extras).toBe(25);
    expect(withX.works).toBeCloseTo(plain.works + 25, 2);
    expect(withX.total).toBeCloseTo(plain.total + 25, 2);
    expect(extrasOf({ ...p, extras: [newExtra('a')], orders: [{ n: 1, at: 1, base: null, total: 0, lines: [], extras: [newExtra('b')] }] }).map(e => e.name)).toEqual(['b', 'a']);
  });
});

describe('change orders', () => {
  it('takes the last agreed sum, then the client approval, then the sum at sending', () => {
    expect(baseTotal(proj())).toBeNull();
    expect(baseTotal(proj({ sent: { at: 1, lines: [], total: 900 } }))).toBe(900);
    expect(baseTotal(proj({ sent: { at: 1, lines: [], total: 900 }, deal: { tier: 'base', drop: [], total: 1000, at: 2 } }))).toBe(1000);
    expect(baseTotal(proj({ deal: { tier: 'base', drop: [], total: 1000, at: 2 }, orders: [{ n: 1, at: 3, base: 1000, total: 1200, lines: [], extras: [] }] }))).toBe(1200);
  });

  it('records changes, pending extra works, numbers and the new sum', () => {
    const rows = [row('a', 'Плита', 7000, 40, 8)];
    const p = proj({ sent: { ...snapshot([row('a', 'Плита', 7000, 32, 8)], 1), total: 1000 }, extras: [{ id: 'x', name: 'Перенос розетки', qty: 2, unit: 'шт', price: 15 }] });
    const o = makeOrder(p, rows, 1130, 50);
    expect(o).toEqual({ n: 1, at: 50, base: 1000, total: 1130, lines: ['01 Плита: автомат C32 → C40'], extras: p.extras });
    const p2 = { ...p, orders: [o] };
    expect(makeOrder(p2, rows, 1200, 60).n).toBe(2);
    expect(makeOrder(p2, rows, 1200, 60).base).toBe(1130);
  });

  it('keeps the sum at sending in the snapshot', () => {
    expect(normSent({ at: 1, lines: [], total: 1234.5 })?.total).toBe(1234.5);
    expect(normSent({ at: 1, lines: [], total: -3 })?.total).toBeUndefined();
    expect(snapshot([], 1, 500).total).toBe(500);
    expect(snapshot([], 1, 0).total).toBeUndefined();
  });

  it('cleans orders from a file', () => {
    expect(normOrders(null)).toBeUndefined();
    const list = normOrders([{ n: 1, at: 5, base: 'x', total: 100, lines: ['a', 7, 'b'], extras: [{ id: 'e', name: 'x', qty: 1, price: 2 }], signs: { client: 'bad' } }, { n: 2 }]);
    expect(list).toHaveLength(1);
    expect(list![0]).toEqual({ n: 1, at: 5, base: null, total: 100, lines: ['a', 'b'], extras: [{ id: 'e', name: 'x', qty: 1, unit: 'шт', price: 2 }] });
    expect(normOrders(Array.from({ length: 40 }, (_, i) => ({ n: i + 1, at: 1, total: 1, lines: [], extras: [] })))).toHaveLength(ORDER_MAX);
  });
});
