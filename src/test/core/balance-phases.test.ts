import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import { cur, init, reducer } from '../../store/reducer';
import type { Phase } from '../../core/types';

it('«Выровнять» не увеличивает перекос фаз и ток ввода', () => {
  const g: [number, Phase][] = [[2300, 'L1'], [1840, 'L1'], [2300, 'L2'], [1840, 'L2'], [1380, 'L3'], [1380, 'L3'], [1380, 'L3']];
  const p = newProject({ sample: false, cfg: { ...defaultCfg(), supply: 3, ko: 1 }, lines: g.map(([w, ph], i) => mkLine('Группа ' + (i + 1), 'power', 8, [['Обогреватель', w, 1]], ph)) }, 'Дом');
  const was = calcAll(p.lines, p.cfg, p);
  expect(was.imb).toBeCloseTo(0, 6);
  const q = cur(reducer(init({ list: [p], cur: p.id }), { t: 'balance' }));
  const now = calcAll(q.lines, q.cfg, q);
  expect(now.P).toBe(was.P);
  expect(now.imb).toBeLessThanOrEqual(was.imb + 1e-6);
  expect(now.Itot).toBeLessThanOrEqual(was.Itot + 1e-6);
});
