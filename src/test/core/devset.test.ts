import { describe, expect, it } from 'vitest';
import { autoIcu, normDev, normUzoSet, poleMod, polesFor, rcdTag } from '../../core/devset';

describe('device settings from a file', () => {
  it('keeps only known values', () => {
    expect(normDev({ curve: 'D', In: 20, poles: '1P+N', icu: 6, rt: 'F', brand: '  ABB  ' })).toEqual({ curve: 'D', In: 20, poles: '1P+N', icu: 6, rt: 'F', brand: 'ABB' });
    expect(normDev({ curve: 'K', In: 17, poles: '5P', icu: 3, rt: 'X', brand: 5 })).toBeUndefined();
    expect(normDev('C')).toBeUndefined();
    expect(normDev({ brand: 'x'.repeat(100) })?.brand).toHaveLength(40);
  });

  it('keeps room protection settings by room name', () => {
    expect(normUzoSet({ Кухня: { rt: 'A', sel: true, In: 40, brand: 'IEK' }, Ванная: { rt: 'Q' }, '': { rt: 'A' } })).toEqual({ Кухня: { rt: 'A', sel: true, In: 40, brand: 'IEK' } });
    expect(normUzoSet({ Кухня: { In: 30 } })).toBeUndefined();
    expect(normUzoSet([1])).toBeUndefined();
    const evil = normUzoSet(JSON.parse('{"__proto__":{"rt":"A"},"constructor":{"rt":"A"},"Кухня":{"rt":"B"}}'));
    expect(evil).toEqual({ Кухня: { rt: 'B' } });
    expect(Object.getPrototypeOf(evil)).toBe(Object.prototype);
    const many = Object.fromEntries(Array.from({ length: 80 }, (_, i) => ['К' + i, { rt: 'A' }]));
    expect(Object.keys(normUzoSet(many) ?? {})).toHaveLength(40);
  });
});

describe('poles', () => {
  it('offers poles by phase count and protection', () => {
    expect(polesFor(false, false)).toEqual(['1P', '1P+N', '2P']);
    expect(polesFor(false, true)).toEqual(['1P+N', '2P']);
    expect(polesFor(true, false)).toEqual(['3P', '3P+N', '4P']);
    expect(polesFor(true, true)).toEqual(['3P+N', '4P']);
  });

  it('takes one module per pole, a switched neutral counts as a pole', () => {
    expect(poleMod('1P')).toBe(1);
    expect(poleMod('1P+N')).toBe(2);
    expect(poleMod('2P')).toBe(2);
    expect(poleMod('3P')).toBe(3);
    expect(poleMod('4P')).toBe(4);
  });
});

describe('residual current type label', () => {
  it('names the type except plain AC', () => {
    expect(rcdTag('AC')).toBe('');
    expect(rcdTag('A')).toBe('тип A');
    expect(rcdTag('B', true)).toBe('тип B, S');
    expect(rcdTag('AC', true)).toBe('тип AC, S');
  });
});

describe('summary for the report', () => {
  it('lists groups and rooms with settings you gave', async () => {
    const { devSummary } = await import('../../core/devset');
    const { mkLine } = await import('../../core/templates');
    const lines = [mkLine('Свет', 'light', 5, []), { ...mkLine('Плита', 'power', 5, []), dev: { curve: 'D' as const, In: 32, poles: '2P' as const, icu: 6, rt: 'A' as const, brand: 'ABB' } }];
    expect(devSummary(lines, { Кухня: { rt: 'F', sel: true, In: 40, brand: 'IEK' } })).toBe('Г2: кривая D, 32 А, 2P, 6 кА, тип A, ABB; УЗО «Кухня»: тип F, S, 40 А, IEK');
    expect(devSummary([mkLine('Свет', 'light', 5, [])], undefined)).toBe('');
  });
});

describe('breaking capacity picked for the panel, ГОСТ IEC 60898-1', () => {
  it('takes the smallest standard capacity that covers the short-circuit current at the panel', () => {
    expect(autoIcu(0.3)).toBe(4.5);
    expect(autoIcu(230 / 4500)).toBe(4.5);
    expect(autoIcu(0.05)).toBe(6);
    expect(autoIcu(0.03)).toBe(10);
  });

  it('falls back to the largest capacity when the loop is too small', () => {
    expect(autoIcu(0.01)).toBe(10);
  });
});
