import { describe, expect, it } from 'vitest';
import type { State } from '../../store/reducer';
import { cur, init, reducer } from '../../store/reducer';
import type { SitePlan } from '../../core/planpoints';
import { planLens } from '../../core/floorplan';
import { fillPlan } from '../../core/planfill';
import { newProject } from '../../core/project';
import { rectAt } from '../../core/roomplan';
import { mkLine } from '../../core/templates';
import { sample } from '../demo';

const plan: SitePlan = {
  levels: [{
    id: 'lv', name: 'Квартира', ratio: 1, cal: [0, 0, 1000, 0, 10000], ceil: 2700, boxes: [], pts: [],
    panels: [{ board: '', x: 60, y: 480 }],
    rooms: [{ id: 'k', name: 'Кухня', at: rectAt([50, 50, 450, 450]) }, { id: 's', name: 'Спальня', at: rectAt([460, 50, 900, 450]) }],
    gaps: [{ id: 'd1', k: 'door', x: 250, y: 455, w: 80 }, { id: 'd2', k: 'door', x: 680, y: 455, w: 80 }]
  }]
};
const fresh = [
  { ...mkLine('Свет: Кухня, Спальня', 'light', 15, [['Светильники', 120, 1]]), id: 'n1' },
  { ...mkLine('Розетки: Кухня', 'socket', 15, [['Чайник', 2000, 1]]), id: 'n2' },
  { ...mkLine('Розетки: Спальня', 'socket', 15, [['Телевизор', 150, 1]]), id: 'n3' }
];

describe('«Расставить точки» после замены групп', () => {
  it('точки прежних групп, которых уже нет, не мешают поставить точки новых', () => {
    const base = newProject(sample(), 'Квартира');
    let s = init({ list: [base], cur: base.id } as State);
    const first = fillPlan(plan, 0, cur(s).lines);
    expect(first.n).toBeGreaterThan(5);
    s = reducer(s, { t: 'sitePlan', plan: first.plan, lens: planLens(undefined, first.plan, cur(s).lines) });
    s = reducer(s, { t: 'planApply', lines: fresh, rooms: [] });
    const now = cur(s);
    const want = fillPlan(plan, 0, now.lines).n;
    expect(want).toBeGreaterThan(5);
    expect(fillPlan(now.plan as SitePlan, 0, now.lines).n, 'поставлено точек').toBe(want);
  });
});
