import { describe, expect, it } from 'vitest';
import type { SitePlan } from '../../core/planpoints';
import type { State } from '../../store/reducer';
import { cur, init, reducer } from '../../store/reducer';
import { isRoute, planLens, planRoutes } from '../../core/floorplan';
import { ontoImage, setLevel, turnLevel } from '../../core/planedit';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import { lines } from '../core/randomplans';

const plan: SitePlan = {
  way: 'wall',
  levels: [{
    id: 'lv', name: 'Квартира', ratio: 1, cal: [0, 0, 1000, 0, 8000], ceil: 2300, boxes: [],
    panels: [{ board: '', x: 351.2, y: 55.5 }],
    rooms: [
      { id: 'r0', name: 'Кухня', at: [53.5, 53.5, 946.5, 53.5, 946.5, 496.5, 53.5, 496.5] },
      { id: 'r1', name: 'Гостиная', at: [53.5, 503.5, 946.5, 503.5, 944.5, 945.5, 53.5, 930.5] }
    ],
    pts: [{ id: 'p0', k: 's', line: 'a', x: 98.2, y: 503.6, h: 100 }, { id: 'p1', k: 's', line: 'a', x: 98.1, y: 931.2, h: 100 }]
  }]
};

describe('поворот снимка', () => {
  it('после «Повернуть» длина в группе та же, что у трассы на сохранённом плане', () => {
    const p = newProject(blank(), 'Квартира');
    const save = (s: State, next: SitePlan): State => reducer(s, { t: 'sitePlan', plan: next, lens: planLens(cur(s).plan, next, cur(s).lines) });
    let s = save(init({ list: [{ ...p, lines }], cur: p.id } as State), plan);
    s = save(s, setLevel(cur(s).plan as SitePlan, 0, ontoImage((cur(s).plan as SitePlan).levels[0], 1.1656058326582575)));
    s = save(s, setLevel(cur(s).plan as SitePlan, 0, turnLevel((cur(s).plan as SitePlan).levels[0])));
    const l = cur(s).lines[0];
    const route = planRoutes(cur(s).plan, cur(s).lines).get('a');
    expect(isRoute(route) && [route.len, route.run.br]).toEqual([l.len, l.byPlan?.br]);
  });
});
