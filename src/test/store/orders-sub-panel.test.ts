import { expect, it } from 'vitest';
import type { Project } from '../../core/types';
import { allRows } from '../../core/boards';
import { calcAll } from '../../core/calc';
import { changeList } from '../../core/changes';
import { newProject } from '../../core/project';
import { snapshot } from '../../core/sent';
import { roomLine } from '../../core/templates';
import { reducer } from '../../store/reducer';
import { sample } from '../demo';

const start = () => {
  const feed = { ...roomLine('Баня', 'power', 30, '', []), feed: {} };
  const light = roomLine('Освещение', 'light', 14, 'Комнаты', [['Люстра', 60, 3]]);
  const stove = { ...roomLine('Каменка', 'power', 6, 'Парилка', [['Электрокаменка', 3000, 1]]), board: feed.id };
  const rows = (p: Project) => allRows(calcAll(p.lines, p.cfg));
  const run = (p: Project, x: Parameters<typeof reducer>[1]): Project => reducer({ list: [p], cur: p.id, sel: '' }, x).list[0];
  const fresh = newProject({ ...sample(), sample: false, lines: [light, feed, stove] }, 'Дом');
  const sent = run(fresh, { t: 'stage', n: 1, at: 1000, sent: snapshot(rows(fresh), 1000, 500) });
  expect(changeList(sent.sent, rows(sent))).toEqual([]);
  const changed = run(sent, { t: 'lineField', id: sent.lines[0].id, field: 'len', value: '20' });
  expect(changeList(changed.sent, rows(changed))).toEqual(['01 Освещение: длина 14 → 20 м']);
  return { rows, changed, saved: run(changed, { t: 'orderAdd', total: 520 }) };
};

it('записанные изменения и новый снимок сметы не теряют группы подщитка', () => {
  const { saved, rows } = start();
  expect.soft(saved.orders?.[0].lines).toEqual(['Г1 Освещение: длина 14 → 20 м']);
  expect(changeList(saved.sent, rows(saved))).toEqual([]);
});
