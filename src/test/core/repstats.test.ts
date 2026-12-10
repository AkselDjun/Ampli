import { describe, expect, it } from 'vitest';
import { groupBars, inputUse, roomShares, typeShares, sortBars } from '../../core/repstats';
import type { Calc, Row } from '../../core/types';

const row = (id: string, type: 'light' | 'socket' | 'power', zone: string, r: Partial<Row['r']>): Row => ({
  l: { id, name: 'Группа ' + id, type, zone, apps: [] } as unknown as Row['l'],
  r: { empty: false, In: 16, I: 8, load: 0.5, drop: 1, limit: 5, pInst: 1000, pd: 1000, status: 'ok', ...r } as Row['r']
});

const calc = (rows: Row[], extra: Partial<Calc> = {}): Calc => ({ rows, P: 9800, Itot: 43, inIn: 50, sumInst: 30300, phases: null, c: { alloc: 12, supply: 1 }, ...extra } as unknown as Calc);

describe('графики отчёта', () => {
  const rows = [
    row('a', 'light', 'Комнаты', { In: 10, I: 0.9, load: 0.09, drop: 0.2, limit: 3, pInst: 200 }),
    row('b', 'socket', 'Кухня', { I: 15, load: 0.94, drop: 4.2, pInst: 4500, status: 'warn' }),
    row('c', 'power', ' Кухня ', { In: 32, I: 31, load: 0.97, drop: 1.1, pInst: 7200 }),
    row('d', 'socket', '', { empty: true, In: null, pInst: 0 })
  ];

  it('берёт группы с подобранным автоматом и сохраняет их номера', () => {
    const bars = groupBars(calc(rows));
    expect(bars.map(b => b.no)).toEqual(['01', '02', '03']);
    expect(bars[1]).toMatchObject({ id: 'b', zone: 'Кухня', type: 'socket', In: 16, load: 0.94, drop: 4.2, limit: 5, status: 'warn' });
    expect(bars[1].dropUse).toBeCloseTo(0.84);
    expect(bars[2].zone).toBe('Кухня');
  });

  it('сортирует по загрузке автомата и по потере напряжения от предела', () => {
    const bars = groupBars(calc(rows));
    expect(sortBars(bars, 'load').map(b => b.id)).toEqual(['c', 'b', 'a']);
    expect(sortBars(bars, 'drop').map(b => b.id)).toEqual(['b', 'c', 'a']);
    expect(sortBars(bars, 'no').map(b => b.id)).toEqual(['a', 'b', 'c']);
  });

  it('делит установленную мощность по помещениям и сводит хвост в «Другие»', () => {
    const s = roomShares(calc(rows));
    expect(s.map(x => [x.label, x.w])).toEqual([['Кухня', 11700], ['Комнаты', 200]]);
    expect(s[0].part).toBeCloseTo(11700 / 11900);
    const many = Array.from({ length: 8 }, (_, i) => row(String(i), 'socket', 'Комната ' + i, { pInst: 1000 * (8 - i) }));
    const t = roomShares(calc(many), 5);
    expect(t).toHaveLength(5);
    expect(t[4]).toMatchObject({ label: 'Другие', w: 3000 + 2000 + 1000 + 4000 });
  });

  it('считает группы без помещения отдельной долей', () => {
    const s = roomShares(calc([row('x', 'socket', '', { pInst: 500 })]));
    expect(s[0].label).toBe('Без помещения');
  });

  it('делит мощность по типам групп', () => {
    expect(typeShares(calc(rows)).map(x => [x.key, x.w])).toEqual([['power', 7200], ['socket', 4500], ['light', 200]]);
  });

  it('показывает использование выделенной мощности и вводного автомата', () => {
    expect(inputUse(calc(rows))).toEqual({ kw: 9.8, alloc: 12, pUse: 9.8 / 12, i: 43, inIn: 50, iUse: 43 / 50, phases: null });
    const three = inputUse(calc(rows, { phases: { L1: 20, L2: 10, L3: 5 }, inIn: 25, c: { alloc: 15, supply: 3 } as Calc['c'] }));
    expect(three.phases).toEqual([['L1', 20, 0.8], ['L2', 10, 0.4], ['L3', 5, 0.2]]);
    expect(inputUse(calc(rows, { inIn: null })).iUse).toBeNull();
  });
});
