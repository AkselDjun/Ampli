import { describe, expect, it } from 'vitest';
import type { PlanPoint, SitePlan } from '../../core/planpoints';
import type { State } from '../../store/reducer';
import { cur, init, reducer } from '../../store/reducer';
import { isRoute, planLens, planRoutes } from '../../core/floorplan';
import { placeLimit, setPoint } from '../../core/planedit';
import { newProject } from '../../core/project';
import { rectAt } from '../../core/roomplan';
import { blank, mkLine } from '../../core/templates';

const lines = [
  { ...mkLine('Споты', 'light', 10, [['Спот', 7, 60]]), id: 'a', lenTyp: true as const },
  { ...mkLine('Люстра', 'light', 10, [['Люстра', 100, 1]]), id: 'b', lenTyp: true as const }
];
const pts: PlanPoint[] = [...Array.from({ length: 60 }, (_q, i): PlanPoint => ({ id: 'q' + i, k: 'l', line: 'a', x: 100 + i * 10, y: 100 })), { id: 'z', k: 'l', line: 'b', x: 900, y: 900 }];
const plan: SitePlan = {
  levels: [{ id: 'lv', name: 'Квартира', ratio: 1, cal: [0, 0, 1000, 0, 10000], ceil: 2700, boxes: [], panels: [{ board: '', x: 60, y: 60 }], rooms: [{ id: 'r', name: 'Зал', at: rectAt([50, 50, 950, 950]) }], pts }]
};

describe('предел 60 точек на группу', () => {
  it('выбор группы у точки не обходит предел, и длина группы совпадает с трассой на плане', () => {
    const p = newProject(blank(), 'Квартира');
    const put = (s: State, next: SitePlan): State => reducer(s, { t: 'sitePlan', plan: next, lens: planLens(cur(s).plan, next, cur(s).lines) });
    let s = put(init({ list: [{ ...p, lines }], cur: p.id } as State), plan);
    expect(placeLimit(cur(s).plan as SitePlan, 0, 'a')).toBe('line');
    s = put(s, setPoint(cur(s).plan as SitePlan, 0, 'z', { line: 'a' }));
    const now = cur(s);
    const route = planRoutes(now.plan, now.lines).get('a');
    const drawn = isRoute(route) ? route.run.br : [];
    const saved = now.lines[0].byPlan?.br ?? [];
    expect(now.plan?.levels[0].pts.filter(q => q.line === 'a').length, 'точек в группе').toBeLessThanOrEqual(60);
    expect(saved.length, 'отводов в расчёте и на плане').toBe(drawn.length);
  });
});
