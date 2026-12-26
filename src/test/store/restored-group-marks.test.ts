import { expect, it } from 'vitest';
import type { Project } from '../../core/types';
import type { Action } from '../../store/reducer';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { reducer } from '../../store/reducer';
import { removedLine } from '../../store/removed';
import { applyMarks, stampOwn } from '../../store/teammarks';

const T = Date.parse('2026-12-24T10:00:00Z');
const MIN = 60_000;

const lead = (p: Project, x: Action, at: number): Project => stampOwn(p, reducer({ list: [p], cur: p.id, sel: '' }, x).list[0], at);

it('замер, исправленный бригадой без связи, остаётся исправленным, если руководитель удалил группу и вернул её', () => {
  const start: Project = { ...newProject({ ...sample(), sample: false }, 'Квартира'), team: { who: ['anna'], names: { anna: 'Анна' } } };
  const id = start.lines[4].id;
  const key = 'meas:' + id + ':zs';
  const measured = applyMarks(start, { [key]: { v: '0,9', at: T, by: 'anna' } });
  const late = { [key]: { v: '1,9', at: T + MIN, by: 'anna' } };
  const was = removedLine({ list: [measured], cur: measured.id, sel: '' }, id);
  if (!was) throw new Error('no line');
  const gone = lead(measured, { t: 'delLine', id }, T + 10 * MIN);
  const back = lead(gone, { t: 'restoreLine', was }, T + 10 * MIN + 3000);
  expect(back.lines.find(l => l.id === id)?.meas?.zs).toBe('0,9');
  expect(applyMarks(measured, late).lines.find(l => l.id === id)?.meas?.zs).toBe('1,9');
  expect(applyMarks(back, late).lines.find(l => l.id === id)?.meas?.zs).toBe('1,9');
});
