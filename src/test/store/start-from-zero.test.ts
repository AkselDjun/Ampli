import { describe, expect, it } from 'vitest';
import { houseSample } from '../../core/houseSample';
import { newProject } from '../../core/project';
import { blank, sample } from '../../core/templates';
import type { Project } from '../../core/types';
import { cur, init, reducer } from '../../store/reducer';

const zero = (p: Project): Project => cur(reducer(init({ list: [p], cur: p.id }), { t: 'replace', content: blank() }));

describe('«Начать с нуля» очищает проект', () => {
  it('у примера квартиры не остаётся ничего от примера', () => {
    const p = zero({ ...newProject(sample(), 'Пример: двухкомнатная квартира'), sample: true });
    expect(p.lines).toEqual([]);
    expect(p.name).toBe('Новый проект');
  });

  it('согласование и смета прежних групп не остаются у пустого проекта', () => {
    const p = zero(newProject(houseSample(), 'Дом Петровых'));
    expect(p.lines).toEqual([]);
    expect(p.deal).toBeUndefined();
    expect(p.sent).toBeUndefined();
  });
});
