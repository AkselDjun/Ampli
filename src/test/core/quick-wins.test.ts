import { describe, expect, it } from 'vitest';
import { orderText } from '../../core/shop';
import { WIRE_RMAX, isCalcId, wireCalc } from '../../core/calcs';
import { groupRange, stickerRows } from '../../core/stickers';
import { calcAll } from '../../core/calc';
import { sampleProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import type { SpecItem } from '../../core/types';

const item = (name: string, qty: string, n: number | null = 1, unit = 'шт'): SpecItem => ({ name, qty, note: '', n, unit });

describe('order text for a shop manager', () => {
  it('lists positions with quantities and nothing about prices or the client', () => {
    const t = orderText([item('Автомат 1P C16', '6 шт', 6), item('Кабель ВВГнг(А)-LS 3×2,5', '120 м', 120, 'м'), item('Гофра 20 мм', 'по месту', null, 'м')]);
    expect(t.split('\n')[0]).toBe('Здравствуйте! Прошу собрать заказ:');
    expect(t).toContain('1. Автомат 1P C16 — 6 шт');
    expect(t).toContain('2. Кабель ВВГнг(А)-LS 3×2,5 — 120 м');
    expect(t).toContain('3. Гофра 20 мм — по месту');
    expect(t).toContain('Всего позиций: 3.');
    expect(t).not.toMatch(/BYN|руб/);
  });

  it('skips positions with zero quantity', () => {
    expect(orderText([item('Автомат 1P C16', '0 шт', 0), item('УЗО 2P 40 А 30 мА', '1 шт')])).toContain('1. УЗО 2P 40 А 30 мА — 1 шт');
    expect(orderText([])).toBe('');
  });
});

describe('cross-section by conductor diameter', () => {
  it('computes the section of a solid conductor and compares it with the nominal', () => {
    const r = wireCalc({ d: 1.78, n: 1, nom: 2.5 });
    expect(r.S).toBeCloseTo(2.488, 2);
    expect(r.level).toBe('ok');
    const low = wireCalc({ d: 1.6, n: 1, nom: 2.5 });
    expect(low.short).toBeCloseTo(19.6, 0);
    expect(low.level).toBe('low');
    expect(wireCalc({ d: 1.72, n: 1, nom: 2.5 }).level).toBe('tol');
  });

  it('adds up the strands of a stranded conductor', () => {
    expect(wireCalc({ d: 0.67, n: 7, nom: 2.5 }).S).toBeCloseTo(2.468, 2);
  });

  it('checks the measured resistance against the maximum of GOST 22483-2012', () => {
    expect(WIRE_RMAX[2.5]).toBe(7.41);
    expect(wireCalc({ d: 1.78, n: 1, nom: 2.5, len: 100, ohm: 0.7 }).rOk).toBe(true);
    expect(wireCalc({ d: 1.78, n: 1, nom: 2.5, len: 100, ohm: 0.9 }).rOk).toBe(false);
    expect(wireCalc({ d: 1.78, n: 1, nom: 2.5 }).rOk).toBeNull();
  });

  it('is a calculator page', () => {
    expect(isCalcId('wire')).toBe(true);
  });
});

describe('residual-current device marks on stickers', () => {
  it('writes group ranges compactly', () => {
    expect(groupRange([0, 1, 2, 4])).toBe('Г1–Г3, Г5');
    expect(groupRange([3])).toBe('Г4');
    expect(groupRange([])).toBe('');
  });

  it('marks breakers with their RCD when the panel has several of them', () => {
    const p = sampleProject();
    const a = calcAll(p.lines, p.cfg);
    const cells = stickerRows(a).flat();
    const rcds = cells.filter(c => c.k === 'uzo');
    expect(a.uzos.length).toBeGreaterThan(1);
    expect(rcds[0].no).toBe('УЗО 1');
    expect(rcds[0].grp).toBe(groupRange(a.uzos[0].groups));
    const g = a.uzos[0].groups[0];
    expect(cells.find(c => c.no === 'Г' + (g + 1))?.rcd).toBe('УЗО 1');
  });

  it('keeps plain labels when one RCD feeds every breaker', () => {
    const lines = [mkLine('Розетки', 'socket', 15, [['Розетка', 1000, 1]]), mkLine('Свет', 'light', 15, [['Лампа', 100, 5]])].map(l => ({ ...l, zone: 'Кухня' }));
    const a = calcAll(lines, { ...defaultCfg(), prot: 'rcd' });
    const cells = stickerRows(a).flat();
    expect(a.uzos).toHaveLength(1);
    expect(cells.find(c => c.k === 'uzo')?.no).toBe('УЗО');
    expect(cells.every(c => !c.rcd)).toBe(true);
  });
});

describe('сечение по диаметру: крайние значения', () => {
  it('берёт 2,5 мм² для неизвестного сечения и не считает сопротивление без замера', () => {
    const r = wireCalc({ d: 1.78, n: 1, nom: 3 });
    expect(r.rMax).toBe(WIRE_RMAX[2.5]);
    expect(r.rKm).toBeNull();
    expect(r.rOk).toBeNull();
    expect(wireCalc({ d: 1.78, n: 1, nom: 2.5, len: Number.NaN, ohm: 1 }).rKm).toBeNull();
    expect(wireCalc({ d: 1.78, n: 1, nom: 2.5, len: 1, ohm: Number.NaN }).rKm).toBeNull();
  });

  it('ограничивает диаметр и число проволок и проверяет сопротивление', () => {
    expect(wireCalc({ d: -1, n: 0, nom: 2.5 }).S).toBe(0);
    const bad = wireCalc({ d: 1.78, n: 1, nom: 2.5, len: 1, ohm: 0.009 });
    expect(bad.rKm).toBeCloseTo(9, 5);
    expect(bad.rOk).toBe(false);
    expect(wireCalc({ d: 1.78, n: 1, nom: 2.5, len: 2, ohm: 0.014 }).rOk).toBe(true);
  });
});
