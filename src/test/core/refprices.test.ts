import { describe, expect, it } from 'vitest';
import { REF_LABOR, priceBook, refLabor, refPrice } from '../../core/refprices';
import { cityOf, guessRegion, normMarket } from '../../core/market';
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

  it('adds reference prices only to empty fields and only when the project asks for them', () => {
    const names = ['Автомат 1P C16', 'Автомат 1P B10', 'Что-то своё'];
    const off = priceBook(names, { 'Автомат 1P C16': 9 }, { cable: 4 }, undefined, '');
    expect(off.on).toBe(false);
    expect(off.prices).toEqual({ 'Автомат 1P C16': 9 });
    expect(off.refPrices).toEqual({ 'Автомат 1P B10': 6.7 });
    const on = priceBook(names, { 'Автомат 1P C16': 9 }, { cable: 4 }, { ref: true }, '');
    expect(on.prices).toEqual({ 'Автомат 1P C16': 9, 'Автомат 1P B10': 6.7 });
    expect(on.labor.cable).toBe(4);
    expect(on.refLabor.cable).toBeUndefined();
    expect(Object.keys(on.labor).sort()).toEqual(WORK_KEYS.slice().sort());
    expect(Object.values(REF_LABOR).every(v => v > 0)).toBe(true);
  });

  it('makes works cheaper outside Minsk and keeps materials the same across the country', () => {
    expect(refLabor('minsk')).toEqual(REF_LABOR);
    expect(refLabor('center').panel).toBeLessThan(REF_LABOR.panel);
    expect(refLabor('village').panel).toBeLessThan(refLabor('town').panel);
    const minsk = priceBook(['Автомат 1P C16'], {}, {}, { ref: true, region: 'minsk' }, '');
    const village = priceBook(['Автомат 1P C16'], {}, {}, { ref: true, region: 'village' }, '');
    expect(village.prices).toEqual(minsk.prices);
    expect(village.labor.socket).toBeLessThan(minsk.labor.socket!);
  });

  it('takes the region from the project address until the electrician picks one', () => {
    expect(guessRegion('г. Минск, ул. Притыцкого, 10')).toBe('minsk');
    expect(guessRegion('Гродно, ул. Ожешко 5')).toBe('center');
    expect(guessRegion('г. Могилёв, пр. Мира')).toBe('center');
    expect(guessRegion('Брестская обл., г. Пинск, ул. Ленина 1')).toBe('town');
    expect(guessRegion('Минский р-н, аг. Ждановичи')).toBe('village');
    expect(guessRegion('д. Озерцо, Минская обл.')).toBe('village');
    expect(guessRegion('ул. Садовая, 3')).toBeUndefined();
    expect(priceBook([], {}, {}, { ref: true }, 'г. Гомель').region).toBe('center');
    expect(priceBook([], {}, {}, { ref: true, region: 'town' }, 'г. Гомель').region).toBe('town');
    expect(priceBook([], {}, {}, undefined, '').region).toBe('minsk');
  });

  it('reads the city of the address for the shop search', () => {
    expect(cityOf('г. Лида, ул. Мира 4')).toBe('Лида');
    expect(cityOf('Гродно, ул. Ожешко 5')).toBe('Гродно');
    expect(cityOf('аг. Ждановичи')).toBe('');
  });

  it('keeps only a valid market of the project', () => {
    expect(normMarket({ ref: true, region: 'village' })).toEqual({ ref: true, region: 'village' });
    expect(normMarket({ ref: 'yes', region: 'moon' })).toBeUndefined();
    expect(normMarket(null)).toBeUndefined();
  });
});
