import { describe, expect, it } from 'vitest';
import type { SitePlan } from '../../core/planpoints';
import { roomIn, walkTo } from '../../core/flatcam';
import { flatOf } from '../../core/flat3d';
import { rectAt } from '../../core/roomplan';

const plan: SitePlan = {
  levels: [{
    id: 'lv', name: 'Квартира', ratio: 1, cal: [0, 0, 1000, 0, 10000], ceil: 2700, boxes: [], panels: [], pts: [],
    rooms: [
      { id: 'h', name: 'Коридор', at: rectAt([100, 100, 500, 400]) },
      { id: 'c', name: 'Кладовая', at: rectAt([100, 438, 500, 488]) },
      { id: 's', name: 'Спальня', at: rectAt([100, 500, 500, 900]) }
    ],
    gaps: [{ id: 'g', k: 'door', x: 300, y: 419, w: 80 }]
  }]
};

describe('«Сквозь стены пройти нельзя»', () => {
  it('из неглубокой кладовой за несущей стеной нельзя выйти в спальню сквозь заднюю стену', () => {
    const flat = flatOf(plan, 0, []);
    if (!flat) throw new Error('нет сцены');
    expect(flat.passes).toHaveLength(1);
    const [x, z] = flat.rooms[0].mid;
    const to = walkTo(flat, [x, z], [x, z + 6]);
    const back = Math.max(...flat.rooms[1].at.map(p => p[1]));
    expect(to[1], 'задняя стена кладовой').toBeLessThanOrEqual(back);
    expect(flat.rooms[roomIn(flat, ...to)]?.name).not.toBe('Спальня');
  });
});
