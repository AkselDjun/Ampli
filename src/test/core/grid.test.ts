import { describe, expect, it } from 'vitest';
import { GRID_STEPS, gridLoad, gridSetStep, gridSetText, gridSteps, normGrid } from '../../core/grid';
import { calcAll } from '../../core/calc';
import { normProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import type { Project } from '../../core/types';

const lines = [
  mkLine('Котёл', 'power', 10, [['Электрокотёл', 9000, 1]], '3'),
  mkLine('Кухня', 'power', 10, [['Варочная панель', 7000, 1]], '3'),
  mkLine('Розетки', 'socket', 15, [['Розетка', 300, 4], ['Розетка', 300, 2]]),
  mkLine('Свет', 'light', 20, [['Лампа', 50, 10]])
];
const cfg = { ...defaultCfg(), supply: 3 as const, obj: 'house' };
const a = calcAll(lines, cfg);

describe('house connection data', () => {
  it('keeps the request fields and the done steps that exist', () => {
    expect(normGrid({})).toBeUndefined();
    expect(normGrid({ res: '  Минский РЭС ', tuNo: '12/3', tuDate: '2026-13', tuKw: '15,5', cat: 'IV', done: { ask: true, tu: false, x: true } })).toEqual({ res: '  Минский РЭС ', tuNo: '12/3', tuKw: '15,5', done: { ask: true } });
    expect(gridSetText(undefined, 'cat', 'II')).toEqual({ cat: 'II' });
    expect(gridSetStep(gridSetStep(undefined, 'bal', true), 'bal', false)).toBeUndefined();
  });

  it('marks steps done from the project and by hand', () => {
    const p = normProject({ cfg, lines, stage: 2, grid: { tuNo: '7', tuDate: '2026-10-01', done: { ask: true } } }) as Project;
    const st = gridSteps(p, calcAll(p.lines, p.cfg));
    expect(st.map(s => s.id)).toEqual(GRID_STEPS.map(s => s.id));
    expect(st.find(s => s.id === 'ask')).toMatchObject({ done: true, auto: false });
    expect(st.find(s => s.id === 'tu')).toMatchObject({ done: true, auto: true });
    expect(st.find(s => s.id === 'mount')).toMatchObject({ done: true, auto: true });
    expect(st.find(s => s.id === 'meas')?.done).toBe(false);
  });
});

describe('load for the request to the grid company', () => {
  it('sums heating and cooking and lists receivers by power', () => {
    const g = gridLoad(a);
    expect(g.phases).toBe(3);
    expect(g.heat).toBeCloseTo(9 * a.P / a.sumInst, 1);
    expect(g.cook).toBeCloseTo(7 * a.P / a.sumInst, 1);
    expect(g.heat + g.cook).toBeLessThan(g.P);
    expect(g.inst).toBe(18.3);
    expect(g.P).toBe(Math.round(a.P / 100) / 10);
    expect(g.ask).toBe(Math.ceil(g.P));
    expect(g.receivers[0]).toEqual({ name: 'Электрокотёл', n: 1, kw: 9 });
    expect(g.receivers.find(r => r.name === 'Розетка')).toEqual({ name: 'Розетка', n: 6, kw: 1.8 });
  });
});

describe('нагрузка для обращения: приборы без названия и мощности', () => {
  it('пропускает пустые приборы и называет безымянные «Прибор»', () => {
    const l = mkLine('Разное', 'power', 10, [['', 1500, 1], ['Пустой', 0, 1], ['Духовой шкаф', 3500, 1]]);
    const a = calcAll([l], defaultCfg());
    const g = gridLoad(a);
    expect(g.receivers.map(r => r.name)).toEqual(['Духовой шкаф', 'Прибор']);
    expect(g.cook).toBeCloseTo(3.5 * a.P / 5000, 1);
    expect(g.heat).toBe(0);
    expect(g.phases).toBe(1);
  });

  it('без приборов даёт нулевую нагрузку и пустой список', () => {
    const g = gridLoad(calcAll([], defaultCfg()));
    expect(g.receivers).toEqual([]);
    expect(g.ask).toBe(0);
  });
});
