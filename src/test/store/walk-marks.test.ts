import { describe, expect, it } from 'vitest';
import type { Action, State } from '../../store/reducer';
import { cur, init, reducer } from '../../store/reducer';
import { newProject } from '../../core/project';
import { blank, mkLine } from '../../core/templates';
import { walkPoints } from '../../core/walk';

const run = (s: State, ...as: Action[]): State => as.reduce(reducer, s);
const start = (stage = 0): State => {
  const p = newProject(blank(), 'Объект');
  const lines = [{ ...mkLine('Свет', 'light', 12, [['Люстра', 100, 1], ['Бра', 40, 2], ['Подсветка', 30, 1]]), zone: 'Спальня' }];
  return init({ list: [{ ...p, lines, stage }], cur: p.id } as State);
};
const marks = (s: State) => Object.fromEntries(walkPoints(cur(s).lines).map(i => [i.name, cur(s).walk?.pts?.[i.key] ?? null]));

describe('отметки на объекте', () => {
  it('удаление одного прибора не снимает отметки обхода с остальных точек группы', () => {
    const s = start();
    const [a, b, c] = walkPoints(cur(s).lines);
    const done = run(s, { t: 'walkPoint', key: a.key, s: 'ok' }, { t: 'walkPoint', key: b.key, s: 'move', note: 'к окну' }, { t: 'walkPoint', key: c.key, s: 'ok' });
    const l = cur(done).lines[0];
    const next = run(done, { t: 'delApp', line: l.id, id: l.apps[0].id });
    expect(marks(next)).toEqual({ Бра: { s: 'move', note: 'к окну' }, Подсветка: { s: 'ok' } });
  });

  it('из двух приборов с одним названием отметка остаётся у своего', () => {
    const p = newProject(blank(), 'Объект');
    const s = init({ list: [{ ...p, lines: [mkLine('Розетки', 'socket', 10, [['Розетка', 300, 1], ['Розетка', 300, 1], ['Чайник', 2000, 1]])] }], cur: p.id } as State);
    const [first, , kettle] = walkPoints(cur(s).lines);
    const l = cur(s).lines[0];
    const next = run(s, { t: 'walkPoint', key: first.key, s: 'ok' }, { t: 'walkPoint', key: kettle.key, s: 'ok' }, { t: 'delApp', line: l.id, id: l.apps[0].id });
    expect(marks(next)).toEqual({ Розетка: null, Чайник: { s: 'ok' } });
  });

  it('отметка переходит за прибором при переименовании и разделении группы', () => {
    const s = start();
    const [, bra] = walkPoints(cur(s).lines);
    const l = cur(s).lines[0];
    const marked = run(s, { t: 'walkPoint', key: bra.key, s: 'move', note: 'к двери' });
    const named = run(marked, { t: 'appField', line: l.id, id: l.apps[1].id, field: 'name', value: 'Светильник' });
    expect(marks(named).Светильник).toEqual({ s: 'move', note: 'к двери' });
    const split = run(marked, { t: 'splitLine', id: l.id, mode: 'half' });
    expect(cur(split).lines).toHaveLength(2);
    expect(marks(split).Бра).toEqual({ s: 'move', note: 'к двери' });
  });
});
