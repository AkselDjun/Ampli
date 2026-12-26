import { expect, it } from 'vitest';
import type { SitePlan } from '../../core/planpoints';
import { fillPlan } from '../../core/planfill';
import { rectAt } from '../../core/roomplan';
import { roomLine } from '../../core/templates';

const plan: SitePlan = {
  levels: [{
    id: 'a', name: 'Этаж 1', ratio: 0.8, cal: [0, 0, 1000, 0, 10000], ceil: 2700, panels: [], pts: [], boxes: [],
    rooms: [
      { id: 'g', name: 'Гостиная', at: rectAt([40, 40, 500, 460]) },
      { id: 'h', name: 'Прихожая', at: rectAt([40, 480, 500, 760]) }
    ],
    gaps: [{ id: 'd', k: 'door', x: 250, y: 470, w: 90 }]
  }]
};

it('розетки предбанника из подщитка бани не ставятся в прихожую дома', () => {
  const house = roomLine('Розетки: гостиная', 'socket', 24, 'Комнаты', [['Телевизор', 150, 1]], { sockets: 8 });
  const feed = roomLine('Баня', 'power', 30, '', []);
  const bath = { ...roomLine('Розетки: предбанник', 'socket', 7, 'Предбанник', [['Чайник', 2000, 1]]), board: feed.id };
  const points = fillPlan(plan, 0, [house, { ...feed, feed: { away: true } }, bath]).plan.levels[0].pts;
  expect(points.filter(p => p.line === house.id).length).toBeGreaterThan(0);
  expect(points.filter(p => p.line === bath.id)).toEqual([]);
});
