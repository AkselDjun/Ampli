import { describe, expect, it } from 'vitest';
import { REF_LABOR, refFill, refPrice } from '../../core/refprices';
import { buildSpec } from '../../core/spec';
import { calcAll } from '../../core/calc';
import { defaultCfg, sample, tplLines } from '../../core/templates';
import { houseSample } from '../../core/houseSample';
import { tierPriceNames } from '../../core/tiers';
import { WORK_KEYS } from '../../core/labor';
import type { Project } from '../../core/types';

const namesOf = (p: Pick<Project, 'cfg' | 'lines'> & Partial<Project>): string[] => [
  ...buildSpec(calcAll(p.lines, p.cfg)).map(i => i.name),
  ...tierPriceNames({ opt: [], ...p } as Project)
];

describe('reference prices of the Belarusian market', () => {
  it('prices every item of the starter projects except devices with a chosen brand', () => {
    const projects = [sample(), houseSample(), ...(['studio', 'k1', 'k3', 'house'] as const).map(k => ({ cfg: defaultCfg(), lines: tplLines(k, true) }))];
    const missing = [...new Set(projects.flatMap(p => namesOf(p)))].filter(n => refPrice(n) === null && !/, (ABB|IEK|EKF|Schneider|Legrand)/.test(n));
    expect(missing).toEqual([]);
  });

  it('grows with the rating, the number of poles and the residual current type', () => {
    expect(refPrice('Автомат 1P C16')).toBe(6.7);
    expect(refPrice('Автомат 1P C32')!).toBeGreaterThan(refPrice('Автомат 1P C16')!);
    expect(refPrice('Вводной автомат 2P C50')!).toBeGreaterThan(refPrice('Автомат 1P C50')!);
    expect(refPrice('Автомат 1P C16, 6 кА')!).toBeGreaterThan(refPrice('Автомат 1P C16')!);
    expect(refPrice('УЗО 2P 40 А 30 мА')).toBe(46);
    expect(refPrice('УЗО 2P 40 А 30 мА тип A')!).toBeGreaterThan(46);
    expect(refPrice('УЗО 2P 40 А 100 мА тип AC, S')!).toBeGreaterThan(46);
    expect(refPrice('ВВГнг(А)-LS 3×2,5')).toBe(5.4);
    expect(refPrice('NYM 3×2,5')!).toBeGreaterThan(5.4);
    expect(refPrice('ВВГнг(А)-LS 5×4')!).toBeGreaterThan(refPrice('ВВГнг(А)-LS 3×4')!);
    expect(refPrice('Нагревательный мат 150 Вт/м² 4,5 м²')).toBe(292.5);
  });

  it('leaves branded devices and unknown items to the electrician', () => {
    expect(refPrice('УЗО 2P 32 А 10 мА тип A, ABB')).toBeNull();
    expect(refPrice('Дифавтомат 4P C16 30 мА тип A, 6 кА, ABB')).toBeNull();
    expect(refPrice('Что-то своё')).toBeNull();
  });

  it('fills only empty prices and works', () => {
    const r = refFill(['Автомат 1P C16', 'Автомат 1P B10', 'Что-то своё'], { 'Автомат 1P C16': 9 }, { cable: 4 });
    expect(r.prices).toEqual({ 'Автомат 1P B10': 6.7 });
    expect(r.labor.cable).toBeUndefined();
    expect(Object.keys(r.labor).sort()).toEqual(WORK_KEYS.filter(k => k !== 'cable').sort());
    expect(Object.values(REF_LABOR).every(v => v > 0)).toBe(true);
  });
});
