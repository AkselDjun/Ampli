import { describe, expect, it } from 'vitest';
import { callSetCause, callSetLine, callSetSym, gridSetStep, gridSetText, normCall, normGrid } from '../../core/svcdata';

describe('данные вызова из файла', () => {
  it('отбрасывает чужие и испорченные значения', () => {
    expect(normCall(null)).toBeUndefined();
    expect(normCall('x')).toBeUndefined();
    expect(normCall({ sym: 'fire' })).toBeUndefined();
    const c = normCall({ sym: 'off', date: '22.12.2026', lines: { a: { m: 'app', app: '  ', ins: {}, leak: 5 }, b: null, c: 'x', d: {} }, causes: ['nbreak', 'npe', 7], done: '   ' });
    expect(c).toEqual({ sym: 'off', lines: { a: { leak: '5' } }, causes: ['nbreak'] });
    expect(normCall({ sym: 'rcd', lines: [] })).toEqual({ sym: 'rcd' });
    expect(normCall({ sym: 'rcd', causes: 'app' })).toEqual({ sym: 'rcd' });
  });

  it('меняет отметки, причины и вид неисправности без вызова в проекте', () => {
    expect(callSetSym(undefined, 'mcb')).toEqual({ sym: 'mcb' });
    const c = callSetLine(undefined, 'g', 'm', 'trip');
    expect(c.lines?.g.m).toBe('trip');
    expect(callSetLine(c, 'g', 'm', 'trip').lines).toBeUndefined();
    expect(callSetLine(callSetLine(c, 'g', 'm', 'app'), 'g', 'app', 'Чайник').lines?.g).toEqual({ m: 'app', app: 'Чайник' });
    expect(callSetLine(c, 'g', 'ins', '').lines?.g).toEqual({ m: 'trip' });
    expect(callSetCause(undefined, 'app', true).causes).toEqual(['app']);
    expect(callSetCause({ sym: 'rcd', causes: ['app'] }, 'app', false).causes).toBeUndefined();
    expect(callSetSym({ sym: 'rcd', causes: ['npe'], lines: { g: { m: 'app' } } }, 'off')).toEqual({ sym: 'off' });
  });
});

describe('данные подключения из файла', () => {
  it('принимает только верные поля и шаги', () => {
    expect(normGrid(undefined)).toBeUndefined();
    expect(normGrid({ res: ' ', tuDate: '1.10.2026', tuKw: '15 кВт', cat: 'IV', done: [] })).toBeUndefined();
    expect(normGrid({ tuKw: '15,5', cat: 'I', done: { ask: true, tu: 'yes', bogus: true } })).toEqual({ tuKw: '15,5', cat: 'I', done: { ask: true } });
    expect(gridSetText(undefined, 'res', 'Брестский РЭС')).toEqual({ res: 'Брестский РЭС' });
    expect(gridSetStep({ done: { ask: true } }, 'ask', false)).toBeUndefined();
  });
});
