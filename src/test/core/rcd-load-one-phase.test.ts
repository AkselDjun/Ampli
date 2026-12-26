import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import { cur, init, reducer } from '../../store/reducer';
import type { Line } from '../../core/types';

it('на одной фазе ток УЗО это сумма токов всех групп, даже если фазы остались от трёхфазного ввода', () => {
  const bath = (name: string): Line => ({ ...mkLine(name, 'power', 8, [['Духовой шкаф', 4000, 1]]), zone: 'Баня', wet: true });
  const p = newProject({ sample: false, cfg: { ...defaultCfg(), ko: 1 }, lines: [bath('Первая'), bath('Вторая'), bath('Третья')] }, 'Баня');
  let s = init({ list: [p], cur: p.id });
  s = reducer(s, { t: 'cfg', field: 'supply', value: 3 });
  s = reducer(s, { t: 'cfg', field: 'supply', value: 1 });
  const q = cur(s);
  const a = calcAll(q.lines, q.cfg, q);
  expect(a.c.supply).toBe(1);
  a.uzos.forEach(u => {
    const sum = u.groups.reduce((t, i) => t + a.rows[i].r.I, 0);
    expect(u.load).toBeCloseTo(sum, 6);
    expect(sum).toBeLessThanOrEqual(40);
  });
});

it('в однофазном подщитке ток УЗО это сумма токов групп, перенесённых с разных фаз дома', () => {
  const group = (id: string, phase: Line['phase']): Line => ({ ...mkLine(id, 'power', 8, [['Духовой шкаф', 4000, 1]], phase), id, zone: 'Баня', wet: true });
  const p = newProject({ sample: false, cfg: { ...defaultCfg(), supply: 3, ko: 1 }, lines: [group('a', 'L1'), group('b', 'L2'), group('c', 'L3')] }, 'Дом');
  let s = reducer(init({ list: [p], cur: p.id }), { t: 'addBoard' });
  const feed = cur(s).lines.find(l => l.feed) as Line;
  s = reducer(s, { t: 'linePhase', id: feed.id, phase: 'L1' });
  cur(s).lines.filter(l => !l.feed).forEach(l => { s = reducer(s, { t: 'lineBoard', id: l.id, board: feed.id }); });
  const q = cur(s);
  const sub = calcAll(q.lines, q.cfg, q).subs![0].a;
  expect(sub.c.supply).toBe(1);
  expect(sub.uzos.length).toBeGreaterThan(0);
  sub.uzos.forEach(u => expect(u.load).toBeCloseTo(u.groups.reduce((t, i) => t + sub.rows[i].r.I, 0), 6));
});
