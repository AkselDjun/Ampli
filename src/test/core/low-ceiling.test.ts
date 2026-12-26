import { describe, expect, it } from 'vitest';
import type { SitePlan } from '../../core/planpoints';
import { flatOf } from '../../core/flat3d';
import { fillPlan } from '../../core/planfill';
import { rectAt } from '../../core/roomplan';
import { mkLine } from '../../core/templates';
import { roomViews } from '../../core/wallview';

const lines = [{ ...mkLine('Кондиционер', 'power', 10, [['Кондиционер', 1500, 1]]), id: 'a' }];
const CEIL = 2100;
const low: SitePlan = {
  levels: [{
    id: 'lv', name: 'Мансарда', ratio: 0.7, cal: [0, 0, 1000, 0, 10000], ceil: CEIL, boxes: [], pts: [],
    panels: [{ board: '', x: 20, y: 200 }],
    rooms: [{ id: 'r', name: 'Спальня', at: rectAt([10, 10, 400, 400]) }]
  }]
};

describe('потолок 210 см', () => {
  it('«Расставить точки» не ставит точку выше потолка, чертёж и 3D показывают одну высоту', () => {
    const { plan } = fillPlan(low, 0, lines);
    const [p] = plan.levels[0].pts;
    expect(p).toMatchObject({ k: 'o', t: 'Кондиционер' });
    const marks = roomViews(plan, 0, lines).rooms.flatMap(r => r.walls);
    const drawn = marks.flatMap(w => w.marks).find(m => m.id === p.id);
    const cuts = marks.flatMap(w => w.cuts);
    expect(p.h, 'высота точки').toBeLessThanOrEqual(CEIL);
    expect(Math.max(...cuts.flatMap(c => [c.h1, c.h2])), 'верх штробы на чертеже').toBeLessThanOrEqual(CEIL);
    expect((flatOf(plan, 0, lines)?.marks.find(m => m.id === p.id)?.h ?? 0) * 1000, 'высота в 3D и на чертеже').toBe(drawn?.h);
  });
});
