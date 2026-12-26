import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { newProject, normProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import { cur, init, reducer } from '../../store/reducer';

it('группа тёплого пола для «ванная» встаёт под УЗО помещения «Ванная» сразу, а не после перезагрузки', () => {
  const washer = { ...mkLine('Стиральная', 'power', 5, [['Стиральная машина', 2000, 1]]), zone: 'Ванная', wet: true };
  const p = newProject({ sample: false, cfg: defaultCfg(), lines: [washer], floor: [{ id: 'r', name: 'ванная', use: 'bath', sys: 'mat', area: 4, wpm: 150 }] }, 'П');
  const s = init({ cur: p.id, list: [p] });
  const now = cur(reducer(s, { t: 'floorApply', id: cur(s).floor![0].id, line: 'new' }));
  const later = normProject(JSON.parse(JSON.stringify(now)))!;
  const rcds = (q: typeof now) => calcAll(q.lines, q.cfg).uzos.length;
  expect(rcds(later)).toBe(1);
  expect(rcds(now)).toBe(rcds(later));
});
