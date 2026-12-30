import { describe, expect, it } from 'vitest';
import type { Line } from '../../core/types';
import type { PlanLevel, PlanPoint, SitePlan } from '../../core/planpoints';
import type { Rect } from '../../core/roomplan';
import { rectAt } from '../../core/roomplan';
import { fillPlan } from '../../core/planfill';
import { mkLine } from '../../core/templates';
import { roomViews, spread, stagger, wallName } from '../../core/wallview';
import { sample } from '../demo';

const room = (id: string, name: string, box: Rect) => ({ id, name, at: rectAt(box) });
const line = (id: string, type: Line['type'] = 'socket', more: Partial<Line> = {}): Line => ({ ...mkLine('Розетки ' + id, type, 10, [['Чайник', 2000, 1]]), id, ...more });
const pt = (id: string, x: number, y: number, more: Partial<PlanPoint> = {}): PlanPoint => ({ id, k: 's', line: 'a', x, y, ...more });

const level = (more: Partial<PlanLevel> = {}): PlanLevel => ({
  id: 'lv', name: 'Квартира', ratio: 0.7, cal: [0, 0, 1000, 0, 10000], ceil: 2700, panels: [], pts: [], boxes: [],
  rooms: [room('r', 'Кухня', [100, 100, 500, 400])],
  ...more
});

const walls = (more: Partial<PlanLevel>, lines: Line[] = [line('a')], extra: Partial<SitePlan> = {}) => {
  const v = roomViews({ levels: [level(more)], ...extra }, 0, lines);
  return { v, w: v.rooms[0].walls };
};

describe('чертёж стены: размеры', () => {
  it('стены идут по часовой стрелке от верхней, длина в миллиметрах', () => {
    const { w } = walls({});
    expect(w.map(x => [x.no, Math.round(x.len), wallName(x)])).toEqual([
      [1, 4000, 'вверху на плане'], [2, 3000, 'справа на плане'], [3, 4000, 'внизу на плане'], [4, 3000, 'слева на плане']
    ]);
  });

  it('порядок стен не зависит от того, в какую сторону обведена комната', () => {
    const { w } = walls({ rooms: [{ id: 'r', name: 'Кухня', at: [100, 400, 500, 400, 500, 100, 100, 100] }] });
    expect(w.map(wallName)).toEqual(['вверху на плане', 'справа на плане', 'внизу на плане', 'слева на плане']);
  });

  it('расстояние считается от левого угла, если смотреть на стену из комнаты', () => {
    const { w } = walls({ pts: [pt('1', 200, 105), pt('2', 495, 150), pt('3', 200, 395), pt('4', 105, 150)] });
    expect(w.map(x => x.marks.map(m => [m.id, Math.round(m.x)]))).toEqual([[['1', 1000]], [['2', 500]], [['3', 3000]], [['4', 2500]]]);
  });

  it('высота берётся у точки, а без неё обычная для вида точки', () => {
    const { w } = walls({ pts: [pt('1', 200, 105), pt('2', 300, 105, { h: 1100, n: 3, t: 'Чайник' }), pt('3', 400, 105, { k: 'w' })] });
    expect(w[0].marks.map(m => [m.h, m.n, m.t])).toEqual([[300, 1, undefined], [1100, 3, 'Чайник'], [900, 1, undefined]]);
  });

  it('светильник на потолке на стену не попадает, бра с высотой попадает', () => {
    const { v, w } = walls({ pts: [pt('1', 200, 105, { k: 'l' }), pt('2', 300, 105, { k: 'l', h: 1800 })] });
    expect(w[0].marks.map(m => m.id)).toEqual(['2']);
    expect(v.away).toEqual([]);
  });

  it('точка в толще стены относится к ближней комнате, точка посреди комнаты названа отдельно', () => {
    const { v, w } = walls({ pts: [pt('1', 200, 92), pt('2', 300, 250), pt('3', 800, 600)] });
    expect(w[0].marks.map(m => m.id)).toEqual(['1']);
    expect(v.away.map(p => p.id)).toEqual(['2', '3']);
  });

  it('дверь и окно стоят на своей стене с шириной', () => {
    const { w } = walls({ gaps: [{ id: 'd', k: 'door', x: 200, y: 406, w: 80 }, { id: 'o', k: 'win', x: 300, y: 94, w: 140 }] });
    expect(w[2].gaps).toMatchObject([{ id: 'd', k: 'door', x: 2600, w: 800 }]);
    expect(w[0].gaps).toMatchObject([{ id: 'o', k: 'win', x: 1300, w: 1400 }]);
    expect(w[1].gaps).toEqual([]);
  });

  it('косая стена измеряется вдоль себя', () => {
    const { w } = walls({ rooms: [{ id: 'r', name: 'Зал', at: [100, 100, 400, 100, 700, 500, 100, 500] }], pts: [pt('1', 550, 300)] });
    const x = w.find(q => q.marks.length);
    expect(Math.round(x?.len ?? 0)).toBe(5000);
    expect(Math.round(x?.marks[0].x ?? 0)).toBe(2500);
  });

  it('без масштаба чертежей нет', () => {
    expect(roomViews({ levels: [level({ cal: undefined })] }, 0, [line('a')]).rooms).toEqual([]);
  });
});

describe('чертёж стены: штробы', () => {
  const panel = [{ board: '', x: 100, y: 390 }];

  it('по потолку кабель спускается от потолка к точке и к щитку', () => {
    const { w } = walls({ panels: panel, pts: [pt('1', 200, 105), pt('2', 300, 105, { h: 1100 })] });
    expect(w[0].cuts).toEqual([
      { x1: 1000, h1: 2700, x2: 1000, h2: 300, n: 1, lines: ['a'] },
      { x1: 2000, h1: 2700, x2: 2000, h2: 1100, n: 1, lines: ['a'] }
    ]);
    expect(w[3].marks).toMatchObject([{ k: 'panel', h: 1500, x: 100 }]);
    expect(w[3].cuts).toMatchObject([{ x1: 100, h1: 2700, h2: 1500, n: 1 }]);
  });

  it('по полу кабель поднимается от пола', () => {
    const { w } = walls({ pts: [pt('1', 200, 105)] }, [line('a')], { way: 'floor' });
    expect(w[0].cuts).toMatchObject([{ h1: 0, h2: 300 }]);
  });

  it('спуски ближе 6 см друг к другу идут одной штробой с двумя кабелями', () => {
    const { w } = walls({ pts: [pt('1', 200, 105), pt('2', 204, 105, { line: 'b', h: 1100 })] }, [line('a'), line('b')]);
    expect(w[0].cuts).toMatchObject([{ h2: 300, n: 2, lines: ['a', 'b'] }]);
  });

  it('вдоль стен под потолком идёт горизонтальная штроба с числом кабелей', () => {
    const { w } = walls({ panels: panel, pts: [pt('1', 200, 100), pt('2', 400, 100)] }, [line('a')], { way: 'wall' });
    const run = w[0].cuts.filter(c => c.h1 === c.h2);
    expect(run.length).toBeGreaterThan(0);
    expect(run.every(c => c.h1 === 2700)).toBe(true);
    expect(Math.min(...run.map(c => c.x1))).toBe(0);
    expect(Math.max(...run.map(c => c.x2))).toBe(3000);
    expect(w[3].cuts.some(c => c.h1 === c.h2 && c.x2 - c.x1 > 2800)).toBe(true);
    expect(w[1].cuts).toEqual([]);
  });

  it('в шлейфе к средней точке подходят два кабеля', () => {
    const { w } = walls({ panels: panel, pts: [pt('1', 200, 105), pt('2', 300, 105), pt('3', 400, 105)] }, [line('a')], { loops: ['a'] });
    expect(w[0].cuts.map(c => c.n)).toEqual([2, 2, 1]);
  });

  it('кабель, который уже проложен, штробить не нужно', () => {
    const { w } = walls({ panels: panel, pts: [pt('1', 200, 105)] }, [line('a', 'socket', { have: ['cab'] })]);
    expect(w[0].cuts).toEqual([]);
    expect(w[0].marks).toHaveLength(1);
    expect(w[3].cuts).toEqual([]);
  });

  it('спуск через окно отмечен, подъём от пола под окном нет', () => {
    const more = { gaps: [{ id: 'o', k: 'win' as const, x: 200, y: 94, w: 140 }], pts: [pt('1', 200, 105)] };
    expect(walls(more).w[0].cuts[0].over).toBe('win');
    expect(walls(more, [line('a')], { way: 'floor' }).w[0].cuts[0].over).toBeUndefined();
  });

  it('после «Расставить точки» каждая точка не на потолке есть ровно на одном чертеже', () => {
    const plan: SitePlan = { levels: [level({
      rooms: [room('k', 'Кухня', [10, 10, 360, 340]), room('b', 'Спальня', [372, 10, 760, 340]), room('h', 'Прихожая', [10, 352, 560, 480]), room('w', 'Ванная', [572, 352, 760, 560])],
      gaps: [{ id: '1', k: 'door', x: 300, y: 346, w: 80 }, { id: '2', k: 'door', x: 440, y: 346, w: 80 }, { id: '3', k: 'door', x: 566, y: 420, w: 80, v: true }]
    })] };
    const lines = sample().lines;
    const f = fillPlan(plan, 0, lines).plan;
    const v = roomViews(f, 0, lines);
    const drawn = v.rooms.flatMap(r => r.walls.flatMap(x => x.marks.map(m => m.id))).sort();
    expect(v.away).toEqual([]);
    expect(drawn).toEqual(f.levels[0].pts.filter(p => p.k !== 'l').map(p => p.id).sort());
  });
});

describe('подписи размеров на чертеже', () => {
  it('близкие подписи уходят во второй и третий ряд, далёкие остаются в первом', () => {
    expect(stagger([0, 10, 20, 60, 65], 30, 3)).toEqual([0, 1, 2, 0, 1]);
    expect(stagger([0, 40, 80], 30, 3)).toEqual([0, 0, 0]);
  });

  it('когда рядов не хватает, подпись встаёт в ряд, который раньше освободится', () => {
    expect(stagger([0, 5, 10, 15], 30, 2)).toEqual([0, 1, 0, 1]);
  });

  it('высоты раздвигаются, но порядок и крайняя нижняя подпись сохраняются', () => {
    expect(spread([0, 5, 30], 12)).toEqual([0, 12, 30]);
    expect(spread([0, 5, 14], 12)).toEqual([0, 12, 24]);
  });
});
