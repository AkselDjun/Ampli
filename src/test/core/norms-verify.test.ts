import { describe, expect, it } from 'vitest';
import { IZ, SECTIONS, TRIP_MULT, KZ_TIME } from '../../core/norms';
import { assumptions, BASIS_LABEL } from '../../core/assumptions';
import { cfgN, loopOhm, shortCircuit, calcLine } from '../../core/calc';
import { defaultCfg, mkLine } from '../../core/templates';

const PUE_134_COPPER = {
  sections: [1.5, 2.5, 4, 6, 10, 16, 25, 35],
  open: [23, 30, 41, 50, 80, 100, 140, 170],
  twoInPipe: [19, 27, 38, 46, 70, 85, 115, 135],
  threeInPipe: [17, 25, 35, 42, 60, 80, 100, 125]
};

const PUE_136_COPPER_AIR = {
  twoCore: [19, 27, 38, 50, 70, 90, 115, 140],
  threeCore: [19, 25, 35, 42, 55, 75, 95, 120]
};

describe('ampacity table for copper cables by ПУЭ 1.3.4 and 1.3.6', () => {
  it('sections', () => expect(SECTIONS).toEqual(PUE_134_COPPER.sections));
  it('open laying of two-core and three-core cables', () => {
    expect(IZ.open[1]).toEqual(PUE_136_COPPER_AIR.twoCore);
    expect(IZ.open[3]).toEqual(PUE_136_COPPER_AIR.threeCore);
  });
  it('hidden laying takes the lower of wires in a pipe and a cable in air', () => {
    expect(IZ.wall[1]).toEqual(PUE_134_COPPER.twoInPipe.map((v, k) => Math.min(v, PUE_136_COPPER_AIR.twoCore[k])));
    expect(IZ.wall[3]).toEqual(PUE_134_COPPER.threeInPipe.map((v, k) => Math.min(v, PUE_136_COPPER_AIR.threeCore[k])));
  });
  it('single wire values are never used for a cable', () => {
    SECTIONS.forEach((_s, k) => {
      expect(IZ.open[1][k]).toBeLessThanOrEqual(PUE_134_COPPER.open[k]);
      expect(IZ.open[3][k]).toBeLessThan(PUE_134_COPPER.open[k]);
    });
  });
});

describe('open laying picks the section by the cable table', () => {
  it('4.4 kW power group gets 2.5 mm² for C20, not 1.5 mm²', () => {
    const c = cfgN({ ...defaultCfg(), method: 'open', minS: 'norm' });
    const r = calcLine(mkLine('Духовка', 'power', 10, [['Духовка', 4400, 1]]), c);
    expect(r.In).toBe(20);
    expect(r.S).toBe(2.5);
  });
  it('24 kW three-phase line gets 6 mm² for C40 by the table: 42 А ≥ 40 А', () => {
    const c = cfgN({ ...defaultCfg(), supply: 3, method: 'open', minS: 'norm' });
    const r = calcLine(mkLine('Котёл', 'power', 10, [['Котёл', 24000, 1]], '3'), c);
    expect(r.In).toBe(40);
    expect(r.S).toBe(6);
  });
  it('24 kW three-phase line gets 10 mm² for C40 with grouping correction 0.9', () => {
    const c = cfgN({ ...defaultCfg(), supply: 3, method: 'open', minS: 'norm', k: 0.9 });
    const r = calcLine(mkLine('Котёл', 'power', 10, [['Котёл', 24000, 1]], '3'), c);
    expect(r.In).toBe(40);
    expect(r.S).toBe(10);
  });
});

describe('protection constants', () => {
  it('trip multiples and disconnection time', () => {
    expect(TRIP_MULT).toEqual({ B: 5, C: 10, D: 20 });
    expect(KZ_TIME).toBe(0.4);
  });
  it('loop resistance grows with length and shrinks with section', () => {
    expect(loopOhm(2.5, 40)).toBeGreaterThan(loopOhm(2.5, 20));
    expect(loopOhm(4, 20)).toBeLessThan(loopOhm(2.5, 20));
  });
  it('short circuit current by Ohm law', () => {
    const z = 0.3 + loopOhm(2.5, 30);
    expect(shortCircuit(2.5, 30, 0.3)).toBeCloseTo(230 / z, 6);
  });
});

describe('hand-checked line results', () => {
  const c = cfgN(defaultCfg());
  it('2200 W kettle line of 20 m: 10 A, B/C16, 2.5 mm²', () => {
    const l = mkLine('Розетки', 'socket', 20, [['Чайник', 2200, 1]]);
    const r = calcLine(l, c);
    expect(r.I).toBeCloseTo(2200 / 230, 6);
    expect(r.In).toBe(16);
    expect(r.S).toBe(2.5);
    const du = 2 * 0.0225 * 20 * r.I / (2.5 * 230) * 100;
    expect(r.drop).toBeCloseTo(du, 6);
  });
  it('7 kW power line of 15 m: C32 and 4 mm² since 38 A × 0.9 = 34.2 A', () => {
    const l = mkLine('Плита', 'power', 15, [['Плита', 7000, 1]]);
    const r = calcLine(l, c);
    expect(r.I).toBeCloseTo(7000 / 230, 6);
    expect(r.In).toBe(32);
    expect(r.S).toBe(4);
  });
});

describe('assumptions list', () => {
  const list = assumptions(cfgN(defaultCfg()));
  it('every entry has name, value, source and a known basis', () => {
    list.forEach(a => {
      expect(a.name).toBeTruthy();
      expect(a.value).toBeTruthy();
      expect(a.source).toBeTruthy();
      expect(BASIS_LABEL[a.basis]).toBeTruthy();
    });
  });
  it('never labels a Russian GOST R source as a Belarusian norm', () => {
    const all = assumptions(cfgN({ ...defaultCfg(), obj: 'house', vr: 'on', spd: 'on', afdd: 'sock' }), { ev: true });
    const gostR = all.filter(a => /ГОСТ Р\s/.test(a.source));
    expect(gostR.length).toBeGreaterThan(0);
    gostR.forEach(a => expect(a.basis).not.toBe('norm'));
    expect(BASIS_LABEL.calc).toBe('Расчётное основание');
  });
  it('marks practice items honestly', () => {
    expect(list.filter(a => a.basis === 'practice').length).toBeGreaterThanOrEqual(3);
  });
  it('reflects configuration', () => {
    const open = assumptions(cfgN({ ...defaultCfg(), method: 'open', zs: 0.5 }));
    expect(open.find(a => a.name === 'Прокладка')?.value).toBe('открытая');
    expect(open.find(a => a.name === 'Петля фаза-нуль питающей сети')?.value).toContain('0,50');
  });
});

import { LEAK_PER_M_MA } from '../../core/norms';


describe('leakage estimate by СН 4.04.01-2019, п. 16.3.7', () => {
  const c = cfgN(defaultCfg());
  it('network part is 10 µA per metre', () => {
    const r = calcLine(mkLine('Свет', 'light', 50, [['Лампа', 100, 1]]), c);
    expect(r.leakEst).toBeCloseTo(50 * LEAK_PER_M_MA + r.I * 0.4, 9);
  });
  it('adds 0.4 mA per ampere for any load without a jump at 32 A', () => {
    const big = calcLine(mkLine('Печь', 'power', 10, [['Печь', 7400, 1]]), c);
    const small = calcLine(mkLine('Печь', 'power', 10, [['Печь', 7300, 1]]), c);
    expect(big.leakEst).toBeCloseTo(10 * LEAK_PER_M_MA + big.I * 0.4, 9);
    expect(small.leakEst).toBeCloseTo(10 * LEAK_PER_M_MA + small.I * 0.4, 9);
    expect(big.leakEst - small.leakEst).toBeLessThan(0.5);
    expect([small.ma, big.ma]).toEqual([30, 30]);
  });
});
