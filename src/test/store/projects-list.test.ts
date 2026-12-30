import { describe, expect, it } from 'vitest';
import { cur, init, reducer } from '../../store/reducer';
import type { Action, State } from '../../store/reducer';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import { sampleProject } from '../demo';

const mk = (): State => {
  const a = sampleProject();
  const b = { ...newProject(blank(), 'Дом'), updated: 1 };
  return init({ cur: a.id, list: [a, b] });
};
const run = (s: State, ...as: Action[]): State => as.reduce(reducer, s);

describe('данные объекта из списка проектов', () => {
  it('меняет название и заказчика другого проекта, не открывая его', () => {
    const s0 = mk();
    const other = s0.list[1];
    const s = run(s0, { t: 'meta', id: other.id, field: 'client', value: 'Ковалёва' }, { t: 'meta', id: other.id, field: 'name', value: 'Дом в Колодищах' });
    expect(s.cur).toBe(s0.cur);
    expect(s.list[1].client).toBe('Ковалёва');
    expect(s.list[1].name).toBe('Дом в Колодищах');
    expect(s.list[1].updated).toBeGreaterThan(1);
    expect(cur(s)).toBe(s0.list[0]);
  });

  it('без id и с неизвестным id ведёт себя предсказуемо', () => {
    const s0 = mk();
    expect(cur(run(s0, { t: 'meta', field: 'address', value: 'Минск' })).address).toBe('Минск');
    expect(run(s0, { t: 'meta', id: 'нет', field: 'address', value: 'Минск' })).toBe(s0);
  });
});

describe('учтённая редакция норм', () => {
  it('запоминается у выбранного проекта', () => {
    const s0 = mk();
    const s1 = run(s0, { t: 'normsOk', id: s0.list[1].id, at: 1796590800000 });
    expect(s1.list[1].normsOk).toBe(1796590800000);
    expect(s1.list[0]).toBe(s0.list[0]);
    expect(run(s0, { t: 'normsOk', id: 'нет', at: 1 })).toBe(s0);
  });
});

describe('архив', () => {
  it('убирает проект в архив и возвращает обратно', () => {
    const s0 = mk();
    const id = s0.list[1].id;
    const s1 = run(s0, { t: 'archiveProject', id, on: true });
    expect(s1.list[1].archived).toBeGreaterThan(0);
    expect(s1.cur).toBe(s0.cur);
    const s2 = run(s1, { t: 'archiveProject', id, on: false });
    expect(s2.list[1]).not.toHaveProperty('archived');
    expect(run(s0, { t: 'archiveProject', id: 'нет', on: true })).toBe(s0);
  });
});
