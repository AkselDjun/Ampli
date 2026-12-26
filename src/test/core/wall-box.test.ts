import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import type { SitePlan } from '../../core/planpoints';
import { isRoute, planRoutes } from '../../core/floorplan';
import { insideRoom } from '../../core/roomplan';
import { lines, planFrom, seed } from './randomplans';

const slanted: SitePlan = {
  way: 'wall',
  levels: [{
    id: 'lv', name: 'Квартира', ratio: 1, cal: [0, 0, 1000, 0, 8000], ceil: 2700, boxes: [],
    panels: [{ board: '', x: 351, y: 55 }],
    rooms: [{ id: 'k', name: 'Кухня', at: [53, 53, 947, 53, 947, 936, 53, 941] }],
    pts: [{ id: 'l', k: 'l', line: 'c', x: 187.1, y: 940.2 }, { id: 's', k: 's', line: 'c', x: 187.1, y: 940.2 }]
  }]
};

describe('вдоль стен в обведённой комнате с косой стеной', () => {
  it('кабель идёт по стенам, а не напрямик через комнату, и Ampli не просит обвести комнату', async () => {
    const r = planRoutes(slanted, lines).get('c');
    expect(isRoute(r) && r.box).toBeTruthy();
    if (!isRoute(r)) return;
    const round = (298 + 884 + 134) * 8 / 1000;
    expect(r.part, 'часть пути посчитана напрямик').toBeUndefined();
    expect(r.len, 'длина до коробки вдоль стен не меньше ' + round.toFixed(1) + ' м плюс спуск 1,2 м').toBeGreaterThan(round + 1);
    let all = 0;
    let bad = 0;
    await fc.assert(fc.property(seed, s => {
      const plan = planFrom({ ...s, way: 'wall', cols: 1, rows: 1, loop: false });
      const lv = plan.levels[0];
      fc.pre(lv.pts.every(p => insideRoom(lv.rooms?.[0].at ?? [], p.x, p.y)));
      planRoutes(plan, lines).forEach((q, id) => {
        if (id === 'b' || !isRoute(q)) return;
        all++;
        if (q.part) bad++;
      });
    }), { numRuns: 1500, seed: 9 });
    expect(bad, bad + ' из ' + all + ' групп').toBe(0);
  });
});
