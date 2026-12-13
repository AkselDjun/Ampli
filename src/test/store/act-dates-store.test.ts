import { describe, expect, it } from 'vitest';
import { cur, init, reducer } from '../../store/reducer';
import type { Action, State } from '../../store/reducer';
import { blank, mkLine } from '../../core/templates';
import { newProject } from '../../core/project';

const at = new Date(2026, 11, 13, 10).getTime();
const run = (s: State, ...as: Action[]): State => as.reduce(reducer, s);

const mk = (stage?: number): State => {
  const l = { ...mkLine('Розетки', 'socket', 10, [['Чайник', 2000, 1]]), id: 'l' };
  const p = { ...newProject(blank(), 'Тест'), lines: [l], ...(stage ? { stage } : {}) };
  return init({ cur: p.id, list: [p] });
};

describe('даты актов по этапу', () => {
  it('ставит дату начала при переходе на монтаж', () => {
    const p = cur(run(mk(1), { t: 'stage', n: 2, at }));
    expect(p.acts?.start).toBe('2026-12-13');
    expect(p.acts?.end).toBe('');
  });
  it('ставит дату окончания при переходе на приёмку', () => {
    const p = cur(run(mk(1), { t: 'stage', n: 2, at }, { t: 'stage', n: 3, at: at + 3 * 864e5 }));
    expect(p.acts).toMatchObject({ start: '2026-12-13', end: '2026-12-16' });
  });
  it('не трогает даты, вписанные вручную', () => {
    const s = run(mk(1), { t: 'acts', field: 'start', value: '2026-12-01' }, { t: 'stage', n: 2, at });
    expect(cur(s).acts?.start).toBe('2026-12-01');
  });
});

describe('первый замер на монтаже', () => {
  it('переводит проект на приёмку и ставит дату окончания', () => {
    const p = cur(run(mk(2), { t: 'lineMeas', id: 'l', field: 'ins', value: '500', at }));
    expect(p.stage).toBe(3);
    expect(p.acts?.end).toBe('2026-12-13');
  });
  it('не меняет этап на других этапах и при пустом значении', () => {
    expect(cur(run(mk(1), { t: 'lineMeas', id: 'l', field: 'ins', value: '500', at })).stage).toBe(1);
    expect(cur(run(mk(2), { t: 'lineMeas', id: 'l', field: 'ins', value: '', at })).stage).toBe(2);
  });
});
