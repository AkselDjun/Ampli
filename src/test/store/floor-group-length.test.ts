import { describe, expect, it } from 'vitest';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import { cur, init, reducer } from '../../store/reducer';

describe('тёплый пол новой группой', () => {
  const start = () => {
    const p = newProject(blank(), 'Дом');
    const s = reducer(init({ list: [p], cur: p.id }), { t: 'floorAdd', use: 'kitchen' });
    const id = cur(s).floor![0].id;
    return reducer(reducer(s, { t: 'floorSet', id, field: 'area', value: '4' }), { t: 'floorApply', id, line: 'new' });
  };

  it('длина, которую электрик не вписывал, помечена типовой, как у любой новой группы', () => {
    const l = cur(start()).lines[0];
    expect(l.len).toBe(10);
    expect(cur(reducer(start(), { t: 'addLine', type: 'power' })).lines[1].lenTyp).toBe(true);
    expect(l.lenTyp).toBe(true);
  });
});
