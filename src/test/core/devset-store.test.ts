import { describe, expect, it } from 'vitest';
import { cur, init, reducer } from '../../store/reducer';
import { normProject } from '../../core/project';
import { sampleProject } from '../demo';

const start = () => {
  const p = normProject({ ...sampleProject(), sample: false }) ?? sampleProject();
  return init({ cur: p.id, list: [p] });
};

describe('настройка аппаратов в проекте', () => {
  it('задаёт и снимает значения аппарата группы', () => {
    let s = start();
    const id = cur(s).lines[0].id;
    s = reducer(s, { t: 'lineDev', id, field: 'curve', value: 'D' });
    s = reducer(s, { t: 'lineDev', id, field: 'brand', value: 'ABB' });
    expect(cur(s).lines[0].dev).toEqual({ curve: 'D', brand: 'ABB' });
    s = reducer(s, { t: 'lineDev', id, field: 'curve', value: 'Q' });
    s = reducer(s, { t: 'lineDev', id, field: 'brand', value: '' });
    expect(cur(s).lines[0]).not.toHaveProperty('dev');
  });

  it('задаёт и снимает значения УЗО помещения', () => {
    let s = start();
    s = reducer(s, { t: 'uzoDev', zone: 'Кухня', field: 'rt', value: 'F' });
    s = reducer(s, { t: 'uzoDev', zone: 'Кухня', field: 'sel', value: true });
    expect(cur(s).cfg.uzoSet).toEqual({ Кухня: { rt: 'F', sel: true } });
    s = reducer(s, { t: 'uzoDev', zone: 'Кухня', field: 'rt', value: null });
    s = reducer(s, { t: 'uzoDev', zone: 'Кухня', field: 'sel', value: false });
    expect(cur(s).cfg).not.toHaveProperty('uzoSet');
  });
});
