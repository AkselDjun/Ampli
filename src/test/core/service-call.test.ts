import { describe, expect, it } from 'vitest';
import { CALL_CAUSES, CALL_STEPS, callSetCause, callSetLine, callSetSym, callStarted, callVerdict, markLabel, normCall } from '../../core/callout';
import { calcAll } from '../../core/calc';
import { defaultCfg, mkLine } from '../../core/templates';
import type { Line } from '../../core/types';

const lines: Line[] = [
  { ...mkLine('Розетки', 'socket', 15, [['Чайник', 2000, 1]]), id: 'k', zone: 'Кухня' },
  { ...mkLine('Свет', 'light', 15, [['Лампа', 50, 6]]), id: 'l', zone: 'Кухня' },
  { ...mkLine('Розетки', 'socket', 15, [['Розетка', 300, 4]]), id: 'b', zone: 'Спальня' }
];
const a = calcAll(lines, { ...defaultCfg(), prot: 'rcd' });

describe('service call data', () => {
  it('keeps only known symptoms, marks, causes and measured values', () => {
    expect(normCall({ sym: 'x' })).toBeUndefined();
    expect(normCall(null)).toBeUndefined();
    const c = normCall({ sym: 'off', date: '2026-12-01', lines: { k: { m: 'app', app: 'Чайник', ins: '2', leak: 'abc12345678' }, l: { m: 'trip' }, e: {} }, causes: ['nbreak', 'rcd', 'zzz'], done: '  ' });
    expect(c).toEqual({ sym: 'off', date: '2026-12-01', lines: { k: { app: 'Чайник', ins: '2', leak: 'abc12345' }, l: { m: 'trip' } }, causes: ['nbreak'] });
  });

  it('toggles a mark, clears the appliance name and drops causes of another symptom', () => {
    let c = callSetLine(undefined, 'k', 'm', 'app');
    c = callSetLine(c, 'k', 'app', 'Чайник');
    expect(c.lines?.k).toEqual({ m: 'app', app: 'Чайник' });
    c = callSetLine(c, 'k', 'm', 'hold');
    expect(c.lines?.k).toEqual({ m: 'hold' });
    c = callSetLine(c, 'k', 'm', 'hold');
    expect(c.lines).toBeUndefined();
    c = callSetCause(c, 'npe', true);
    expect(c.causes).toEqual(['npe']);
    c = callSetSym(c, 'mcb');
    expect(c.causes).toBeUndefined();
    expect(callSetCause(c, 'short', false).causes).toBeUndefined();
  });

  it('has steps and causes for every symptom and names unchecked groups', () => {
    for (const s of ['rcd', 'mcb', 'off'] as const) {
      expect(CALL_STEPS[s].length).toBeGreaterThan(2);
      expect(CALL_CAUSES.some(x => x.sym.includes(s))).toBe(true);
    }
    expect(markLabel('rcd', undefined)).toBe('не проверена');
    expect(markLabel('off', 'trip')).toBe('Нет питания');
  });
});

describe('service call verdict', () => {
  it('waits for marks before giving a verdict', () => {
    expect(callVerdict(undefined, a).status).toBe('none');
    expect(callVerdict({ sym: 'rcd' }, a)).toMatchObject({ status: 'none', checked: 0, total: 3 });
    expect(callStarted({ sym: 'rcd' })).toBe(false);
  });

  it('finds a group that trips without appliances and low insulation by the table 4.4.46', () => {
    const v = callVerdict({ sym: 'rcd', lines: { k: { m: 'hold' }, l: { m: 'trip', ins: '0,2' }, b: { m: 'hold' } } }, a);
    expect(v.status).toBe('found');
    expect(v.checked).toBe(3);
    expect(v.findings[0]).toMatchObject({ k: 'bad', line: 'l' });
    const ins = v.findings.find(f => f.id === 'ins-l');
    expect(ins).toMatchObject({ k: 'bad', ref: 'ТКП 339-2022, п. 4.4.26.1, табл. 4.4.46' });
    expect(ins?.text).toContain('0,2 МОм меньше 0,5 МОм');
  });

  it('points at the appliance and checks the leakage against a third of the RCD rating', () => {
    const v = callVerdict({ sym: 'rcd', lines: { k: { m: 'app', app: 'Чайник', leak: '12' } } }, a);
    expect(v.findings.find(f => f.id === 'app-k')?.text).toContain('«Чайник»');
    expect(v.findings.find(f => f.id === 'leak-k')).toMatchObject({ k: 'warn', ref: 'СН 4.04.01-2019, п. 16.3.7' });
    expect(callVerdict({ sym: 'rcd', lines: { k: { leak: '3' } } }, a).findings[0]).toMatchObject({ k: 'ok' });
  });

  it('suspects summed leakage when every group holds on its own', () => {
    const v = callVerdict({ sym: 'rcd', lines: { k: { m: 'hold' }, l: { m: 'hold' }, b: { m: 'hold' } } }, a);
    expect(v.status).toBe('found');
    expect(v.findings.some(f => f.id === 'sum')).toBe(true);
    expect(callVerdict({ sym: 'mcb', lines: { k: { m: 'hold' }, l: { m: 'hold' }, b: { m: 'hold' } } }, a)).toMatchObject({ status: 'clear', label: 'Неисправность не найдена' });
  });

  it('reports chosen causes as found', () => {
    const v = callVerdict({ sym: 'off', causes: ['nbreak'] }, a);
    expect(v).toMatchObject({ status: 'found', label: 'Причина найдена' });
    expect(v.findings[0].text).toBe('Обрыв нуля.');
  });
});

describe('данные вызова и подключения в первом экране', () => {
  it('совпадают с причинами, отметками и шагами экранов', async () => {
    const { CALL_CAUSES, CALL_MARKS } = await import('../../core/callout');
    const { GRID_STEPS } = await import('../../core/grid');
    const { CAUSE_SYMS, MARK_SYMS, GRID_STEP_IDS } = await import('../../core/svcdata');
    expect(CALL_CAUSES.map(c => c.id)).toEqual(Object.keys(CAUSE_SYMS));
    expect(CALL_CAUSES.every(c => c.sym.length > 0)).toBe(true);
    for (const [sym, marks] of Object.entries(CALL_MARKS)) expect(marks.map(m => m[0])).toEqual(MARK_SYMS[sym as keyof typeof MARK_SYMS]);
    expect(GRID_STEPS.map(s => s.id)).toEqual(GRID_STEP_IDS);
  });
});

describe('вывод вызова: крайние случаи', () => {
  const a = calcAll(lines, defaultCfg());
  it('при «Нет питания» ищет обрыв, а прибор без названия описывает без кавычек', () => {
    const off = callVerdict({ sym: 'off', lines: { k: { m: 'trip' } } }, a);
    expect(off.findings[0].text).toContain('ищите обрыв');
    const app = callVerdict({ sym: 'mcb', lines: { l: { m: 'app' } } }, a);
    expect(app.findings[0].text).toContain('Отключает с прибором: проверьте');
  });

  it('хорошая изоляция и утечка в пределах дают «ok», неверные числа пропускаются', () => {
    const v = callVerdict({ sym: 'rcd', lines: { k: { ins: '50', leak: '1' }, b: { ins: 'x', leak: '-3' } } }, a);
    expect(v.findings.filter(f => f.k === 'ok').length).toBeGreaterThanOrEqual(2);
    expect(v.findings.some(f => f.line === 'b')).toBe(false);
  });
});
