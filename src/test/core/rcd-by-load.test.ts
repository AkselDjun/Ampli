import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { RCD_STD } from '../../core/norms';
import { defaultCfg, mkLine } from '../../core/templates';
import type { Cfg, Line } from '../../core/types';
import { sample } from '../demo';

const z = (l: Line, zone: string, o: Partial<Line> = {}): Line => ({ ...l, zone, ...o });
const cfg = (o: Partial<Cfg> = {}): Cfg => ({ ...defaultCfg(), prot: 'rcd', ...o });

describe('номинал УЗО по току нагрузки групп', () => {
  it('ряд номиналов УЗО включает 32 А', () => {
    expect(RCD_STD).toEqual([16, 25, 32, 40, 63, 80, 100]);
  });

  it('берёт сумму токов групп, а не сумму автоматов', () => {
    const lines = [
      z(mkLine('Свет', 'light', 10, [['Люстра', 200, 1]]), 'Комнаты'),
      z(mkLine('Розетки 1', 'socket', 14, [['Телевизор', 1900, 1]]), 'Комнаты'),
      z(mkLine('Розетки 2', 'socket', 16, [['Компьютер', 2700, 1]]), 'Комнаты'),
      z(mkLine('Кондиционер', 'power', 16, [['Кондиционер', 850, 1]]), 'Комнаты')
    ];
    const a = calcAll(lines, cfg({ ko: 1 }));
    const u = a.uzos[0];
    expect(a.inIn).toBe(32);
    expect(u.sumIn).toBe(52);
    expect(u.load).toBeCloseTo(a.rows.reduce((s, x) => s + x.r.I, 0), 6);
    expect(u.In).toBe(32);
    expect(calcAll(lines, cfg({ ko: 0.75 })).uzos[0].In).toBe(25);
  });

  it('не ставит УЗО меньше наибольшего автомата под ним', () => {
    const lines = [
      z(mkLine('Варочная панель', 'power', 7, [['Варочная панель', 7000, 1]]), 'Кухня'),
      z(mkLine('Свет', 'light', 7, [['Светильник', 36, 1]]), 'Кухня')
    ];
    const u = calcAll(lines, cfg()).uzos[0];
    expect(u.In).toBe(32);
  });

  it('не берёт УЗО больше вводного автомата, если ток групп выше ввода', () => {
    const a = calcAll(sample().lines.map(l => ({ ...l, prot: undefined })), cfg({ ko: 0.35 }));
    const kitchen = a.uzos.find(u => u.zone === 'Кухня');
    expect(kitchen?.load).toBeGreaterThan(a.inIn as number);
    expect(kitchen?.In).toBe(RCD_STD.find(x => x >= (a.inIn as number)));
  });

  it('ванная на 10 мА остаётся на одном УЗО, пока ток групп до 40 А', () => {
    const a = calcAll(sample().lines, { ...sample().cfg, prot: 'rcd' });
    const bath = a.uzos.filter(u => u.zone.startsWith('Ванная'));
    expect(bath).toHaveLength(1);
    expect(bath[0].ma).toBe(10);
    expect(bath[0].In).toBeLessThanOrEqual(40);
  });

  it('у трёхфазного УЗО считает ток самой загруженной фазы', () => {
    const lines = [
      z(mkLine('Розетки L1', 'socket', 10, [['Чайник', 2300, 1]], 'L1'), 'Кухня'),
      z(mkLine('Розетки L2', 'socket', 10, [['Чайник', 2300, 1]], 'L2'), 'Кухня'),
      z(mkLine('Розетки L3', 'socket', 10, [['Чайник', 2300, 1]], 'L3'), 'Кухня')
    ];
    const a = calcAll(lines, cfg({ supply: 3 }));
    const u = a.uzos[0];
    expect(u.four).toBe(true);
    expect(u.load).toBeCloseTo(10, 6);
    expect(u.In).toBe(16);
  });
});

describe('поправка на группировку по умолчанию', () => {
  it('в новом проекте 1: кабель по одному в трубе', () => {
    expect(defaultCfg().k).toBe(1);
  });

  it('группа C25 получает 2,5 мм² при поправке 1 и 4 мм² при 0,9', () => {
    const l = [mkLine('Духовой шкаф', 'power', 6, [['Духовой шкаф', 5000, 1]])];
    expect(calcAll(l, cfg({ prot: 'rcbo' })).rows[0].r.S).toBe(2.5);
    expect(calcAll(l, cfg({ prot: 'rcbo', k: 0.9 })).rows[0].r.S).toBe(4);
  });
});
