import { describe, expect, it } from 'vitest';
import type { Action, State } from '../../store/reducer';
import { cur, init, reducer } from '../../store/reducer';
import { newProject } from '../../core/project';
import { houseSample } from '../../core/houseSample';
import { blank, mkLine, tplLines } from '../../core/templates';
import { calcAll, cfgN } from '../../core/calc';
import type { Line, Project } from '../../core/types';

const run = (s: State, ...as: Action[]): State => as.reduce(reducer, s);
const open = (p: Project): State => init({ list: [p], cur: p.id } as State);
const phases = (s: State, ids: string[]) => ids.map(id => cur(s).lines.find(l => l.id === id)?.phase);

describe('фазы групп', () => {
  it('добавление пустой группы не переставляет фазы уже собранных групп', () => {
    const s = open(newProject(houseSample(), 'Дом'));
    const ids = cur(s).lines.map(l => l.id);
    const uzo = (x: State) => calcAll(cur(x).lines, cur(x).cfg, cur(x)).uzos.map(u => u.zone + ' ' + u.In);
    const next = run(s, { t: 'addLine', type: 'light' });
    expect({ ph: phases(next, ids), uzo: uzo(next).slice(0, uzo(s).length) }).toEqual({ ph: phases(s, ids), uzo: uzo(s) });
  });

  it('фаза, выбранная вручную, остаётся после «3 фазы → 1 фаза → 3 фазы»', () => {
    const p = newProject(blank(), 'Дом');
    const s = open({ ...p, cfg: { ...p.cfg, supply: 3 }, lines: tplLines('k2', true) });
    const id = cur(s).lines[1].id;
    const own = run(s, { t: 'linePhase', id, phase: 'L3' });
    const all = cur(own).lines.map(l => l.id);
    const back = run(own, { t: 'cfg', field: 'supply', value: '1' }, { t: 'cfg', field: 'supply', value: '3' });
    expect(phases(back, all)).toEqual(phases(own, all));
  });

  it('новая группа встаёт на наименее загруженную фазу своего щитка', () => {
    const p = newProject(blank(), 'Дом');
    const on = (id: string, phase: Line['phase'], w: number): Line => ({ ...mkLine(id, 'power', 5, [['Прибор', w, 1]], phase), id });
    const s = open({ ...p, cfg: { ...p.cfg, supply: 3 }, lines: [on('a', 'L1', 2000), on('b', 'L2', 500), on('c', 'L3', 3000)] });
    const next = run(s, { t: 'addLine', type: 'socket' });
    expect(cur(next).lines.map(l => l.phase)).toEqual(['L1', 'L2', 'L3', 'L2']);
    const more = run(open({ ...p, cfg: { ...p.cfg, supply: 3 } }), { t: 'addLine', type: 'socket' }, { t: 'addLine', type: 'socket' }, { t: 'addLine', type: 'socket' });
    expect(cur(more).lines.map(l => l.phase)).toEqual(['L1', 'L2', 'L3']);
  });

  it('при первом переходе на три фазы группы раскладываются по фазам', () => {
    const p = newProject(blank(), 'Дом');
    const s = open({ ...p, lines: tplLines('k2', true).map(l => ({ ...l, phase: 'L1' as const })) });
    const next = run(s, { t: 'cfg', field: 'supply', value: '3' });
    expect(new Set(cur(next).lines.map(l => l.phase)).size).toBeGreaterThan(1);
  });
});

describe('пустое поле «Коэффициент Ко»', () => {
  it('расчёт идёт по значению по умолчанию для объекта, а не по 0,75 старых проектов', () => {
    const p = newProject(blank(), 'Квартира');
    const s = run(open(p), { t: 'cfg', field: 'ko', value: '' });
    expect(cfgN(cur(s).cfg).ko).toBe(cfgN(p.cfg).ko);
    expect(cfgN({ ...p.cfg, obj: 'house', ko: '' }).ko).toBe(0.5);
    expect(cfgN({ ...p.cfg, ko: undefined as unknown as number }).ko).toBe(0.75);
  });
});
