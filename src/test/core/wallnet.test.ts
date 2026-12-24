import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import type { Line } from '../../core/types';
import type { CableWay, PlanLevel, PlanPoint, SitePlan } from '../../core/planpoints';
import { planLens, routeOf, wayOf } from '../../core/floorplan';
import { wallNet } from '../../core/wallnet';
import { setLineWay, setWay } from '../../core/planedit';
import { insideRoom, rectAt } from '../../core/roomplan';
import { calcAll } from '../../core/calc';
import { autoQty } from '../../core/labor';
import { hiddenWorks } from '../../core/acts';
import { defaultCfg, mkLine } from '../../core/templates';

const pt = (id: string, k: PlanPoint['k'], x: number, y: number, more: Partial<PlanPoint> = {}): PlanPoint => ({ id, k, line: 'g', x, y, h: 2700, ...more });
const room = (id: string, l: number, t: number, r: number, b: number) => ({ id, name: id, at: rectAt([l, t, r, b]) });
const level = (more: Partial<PlanLevel> = {}): PlanLevel => ({
  id: 'lv', name: 'Квартира', ratio: 0.8, cal: [0, 0, 1000, 0, 10000], ceil: 2700, panels: [{ board: '', x: 100, y: 200, h: 2700 }], pts: [], boxes: [],
  rooms: [room('A', 100, 100, 500, 500), room('B', 520, 100, 900, 500)], ...more
});
const line = (more: Partial<Line> = {}): Line => ({ ...mkLine('Розетки', 'socket', 15, [['Чайник', 2000, 1]]), id: 'g', ...more });
const go = (lv: PlanLevel, way?: 'wall' | 'floor', l = line()) => {
  const r = routeOf({ levels: [lv], ...(way ? { way } : {}) }, [l], l);
  if ('gap' in r) throw new Error('gap ' + r.gap);
  return r;
};

describe('кабель вдоль стен', () => {
  it('обходит комнату по стенам, а по потолку идёт напрямик', () => {
    const lv = level({ pts: [pt('a', 's', 500, 200)] });
    expect(go(lv).len).toBeCloseTo(4);
    const r = go(lv, 'wall');
    expect(r.len).toBeCloseTo(6);
    expect(r.legs[0].pts).toEqual([100, 200, 100, 100, 500, 100, 500, 200]);
    expect(r.part).toBeUndefined();
  });

  it('проходит в соседнюю комнату сквозь общую стену', () => {
    const r = go(level({ pts: [pt('a', 's', 900, 200)] }), 'wall');
    expect(r.len).toBeCloseTo(10);
    for (let i = 2; i < r.legs[0].pts.length; i += 2) {
      const p = r.legs[0].pts;
      expect(p[i] === p[i - 2] || p[i + 1] === p[i - 1]).toBe(true);
    }
  });

  it('к точке в стороне от стены подходит от ближайшей стены', () => {
    const r = go(level({ pts: [pt('a', 's', 300, 150)] }), 'wall');
    expect(r.len).toBeCloseTo(1 + 2 + 0.5);
  });

  it('ставит коробку на стене, где кабеля уходит меньше', () => {
    const r = go(level({ pts: [pt('a', 's', 300, 100), pt('b', 's', 500, 300)] }), 'wall');
    expect(r.box).toMatchObject({ y: 100 });
    expect(r.len + r.run.br.reduce((s, m) => s + m, 0)).toBeCloseTo(7);
  });

  it('слушается передвинутой коробки', () => {
    const r = go(level({ pts: [pt('a', 's', 300, 100), pt('b', 's', 500, 300)], boxes: [{ line: 'g', x: 100, y: 400 }] }), 'wall');
    expect(r.box).toMatchObject({ x: 100, y: 400, own: true });
    expect(r.len).toBeCloseTo(2);
  });

  it('без обведённых комнат или в отдельной комнате считает напрямик и говорит об этом', () => {
    expect(go(level({ rooms: undefined, pts: [pt('a', 's', 500, 200)] }), 'wall')).toMatchObject({ len: 4, part: true });
    const apart = level({ rooms: [room('A', 100, 100, 300, 500), room('B', 600, 100, 900, 500)], pts: [pt('a', 's', 700, 100)] });
    expect(go(apart, 'wall').part).toBe(true);
  });

  it('одна точка вне обведённых комнат не сбивает путь остальных', () => {
    const near = [pt('a', 's', 500, 200), pt('b', 's', 500, 400)];
    const r = go(level({ pts: [...near, pt('c', 's', 300, 760)] }), 'wall');
    const net = wallNet(level({ pts: near, boxes: [{ line: 'g', x: r.box!.x, y: r.box!.y }] }));
    expect(r.part).toBe(true);
    expect(net?.path([100, 200], [r.box!.x, r.box!.y])).not.toBeNull();
    expect(r.box!.x === 100 || r.box!.x === 500 || r.box!.y === 100 || r.box!.y === 500).toBe(true);
  });

  it('комнаты, нарисованные с небольшим нахлёстом, остаются соседними', () => {
    const lv = level({ pts: [pt('a', 's', 880, 200)], rooms: [room('A', 100, 100, 500, 500), room('B', 495, 100, 900, 500)] });
    expect(go(lv, 'wall').part).toBeUndefined();
    const far = level({ pts: [pt('a', 's', 880, 200)], rooms: [room('A', 100, 100, 500, 500), room('B', 440, 100, 900, 500)] });
    expect(go(far, 'wall').part).toBe(true);
  });

  it('никогда не короче прямого пути и не идёт через середину комнаты', () => {
    const at = fc.record({ x: fc.integer({ min: 101, max: 899 }), y: fc.integer({ min: 101, max: 499 }) });
    fc.assert(fc.property(fc.array(at, { minLength: 1, maxLength: 5 }), spots => {
      const pts = spots.map((s, i) => pt('p' + i, 's', s.x, s.y));
      const lv = level({ pts });
      const r = go(lv, 'wall');
      expect(r.part).toBeUndefined();
      const own = new Set(pts.map(p => p.x + ':' + p.y));
      r.legs.forEach(g => {
        for (let i = 0; i < g.pts.length; i += 2) {
          const [x, y] = [g.pts[i], g.pts[i + 1]];
          if (!own.has(x + ':' + y)) expect(lv.rooms!.some(q => insideRoom(q.at, x, y) && x > q.at[0] && y > q.at[1])).toBe(false);
        }
      });
      if (pts.length === 1) expect(r.len).toBeGreaterThanOrEqual(go(lv).len - 0.01);
    }), { numRuns: 60 });
  });

  it('угол трассы не срезается наискосок, когда рядом с ним почти совпадающий угол соседа', () => {
    const lv = level({ rooms: [room('A', 100, 250.4, 415.7, 500), room('B', 100, 30, 415.6, 237)], pts: [pt('p', 's', 233, 254), pt('q', 's', 412, 480)] });
    const way = wallNet(lv)?.path([233, 254], [412, 480]);
    expect(way?.pts).toEqual([233, 254, 233, 250.4, 415.7, 250.4, 415.7, 480, 412, 480]);
  });
});

describe('способ прокладки', () => {
  const lamp = line({ id: 'l', type: 'light' });
  const g = line();
  it('берётся с группы, затем с плана, свет всегда по потолку', () => {
    const p: SitePlan = { levels: [level()], way: 'floor', ways: { g: 'wall', l: 'floor' } };
    expect([wayOf(p, g), wayOf(p, line({ id: 'x' })), wayOf(p, lamp), wayOf({ levels: [] }, g)]).toEqual<CableWay[]>(['wall', 'floor', 'ceil', 'ceil']);
  });

  it('у группы хранится, только если отличается от плана', () => {
    let p: SitePlan = { levels: [] };
    p = setLineWay(p, 'g', 'wall');
    expect(p).toEqual({ levels: [], ways: { g: 'wall' } });
    expect(setLineWay(p, 'g', 'ceil')).toEqual({ levels: [] });
    expect(setWay(p, 'wall')).toEqual({ levels: [], way: 'wall' });
    expect(setWay({ levels: [], way: 'wall' }, 'ceil')).toEqual({ levels: [] });
  });

  it('штроба по потолку и полу это только спуски и подъёмы, вдоль стен вся трасса', () => {
    const lv = level({ panels: [{ board: '', x: 100, y: 200, h: 1700 }], pts: [pt('a', 's', 500, 200, { h: 300 })] });
    expect(go(lv).run.ch).toBeCloseTo(1 + 2.4);
    expect(go(lv, 'floor').run.ch).toBeCloseTo(1.7 + 0.3);
    expect(go(lv, 'wall').run.ch).toBeCloseTo(go(lv, 'wall').len);
  });

  it('кабель целиком вдоль стен не уходит на перекрытия из-за округления кусков', () => {
    const lv = level({ panels: [{ board: '', x: 105, y: 203, h: 1500 }], pts: [pt('a', 's', 495, 213, { h: 300 }), pt('b', 's', 495, 407, { h: 300 }), pt('c', 's', 304, 495, { h: 300 })] });
    const act = (way?: 'wall') => {
      const x = planLens(undefined, { levels: [lv], ...(way ? { way } : {}) }, [line({ lenTyp: true })]).g!;
      const a = calcAll([line({ len: x.len, byPlan: x.run })], defaultCfg());
      return { text: hiddenWorks(a)[0], ...autoQty(a) };
    };
    const wall = act('wall');
    expect(wall.text).not.toContain('по перекрытиям');
    expect(wall.chase).toBe(wall.cable);
    expect(act().text).toContain('в штробах и по перекрытиям');
  });

  it('смета берёт штробу с плана, без плана по длине кабеля', () => {
    const r = go(level({ panels: [{ board: '', x: 100, y: 200, h: 1700 }], pts: [pt('a', 's', 500, 200, { h: 300 })] }));
    const drawn = autoQty(calcAll([line({ len: r.len, byPlan: r.run })], defaultCfg()));
    expect(drawn.chase).toBe(4);
    expect(drawn.cable).toBeGreaterThan(drawn.chase);
    const plain = autoQty(calcAll([line({ len: r.len })], defaultCfg()));
    expect(plain.chase).toBe(plain.cable);
  });
});
