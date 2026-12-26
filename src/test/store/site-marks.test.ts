import { describe, expect, it } from 'vitest';
import type { Action, State } from '../../store/reducer';
import { cur, init, reducer } from '../../store/reducer';
import { newProject } from '../../core/project';
import { blank, mkLine } from '../../core/templates';

const run = (s: State, ...as: Action[]): State => as.reduce(reducer, s);
const start = (stage = 0): State => {
  const p = newProject(blank(), 'Объект');
  const lines = [{ ...mkLine('Свет', 'light', 12, [['Люстра', 100, 1], ['Бра', 40, 2], ['Подсветка', 30, 1]]), zone: 'Спальня' }];
  return init({ list: [{ ...p, lines, stage }], cur: p.id } as State);
};

describe('отметки на объекте', () => {
  it('буквы в поле замера не переводят проект на «Приёмку» и не ставят дату окончания работ', () => {
    const s = start(2);
    const next = run(s, { t: 'lineMeas', id: cur(s).lines[0].id, field: 'zs', value: 'абв' });
    expect(cur(next).lines[0].meas?.zs ?? '').toBe('');
    expect({ stage: cur(next).stage, end: cur(next).acts?.end ?? '' }).toEqual({ stage: 2, end: '' });
  });

  it('тёплый пол после переименования помещения не записывается в свою группу второй нагрузкой', () => {
    let s = run(start(), { t: 'floorAdd', use: 'bath' });
    const id = cur(s).floor![0].id;
    s = run(s, { t: 'floorSet', id, field: 'area', value: '3,5' }, { t: 'floorApply', id, line: 'new' });
    const line = cur(s).lines.slice(-1)[0].id;
    const watts = () => cur(s).lines.find(l => l.id === line)!.apps.reduce((n, x) => n + Number(x.w), 0);
    const was = watts();
    s = run(s, { t: 'floorSet', id, field: 'name', value: 'Санузел' }, { t: 'floorApply', id, line });
    expect(watts()).toBe(was);
  });
});
