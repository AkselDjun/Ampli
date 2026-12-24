import { describe, expect, it } from 'vitest';
import type { PlanLevel, PlanPoint, SitePlan } from '../../core/planpoints';
import { PLAN_LEVELS, PLAN_LINE_POINTS, PLAN_POINTS } from '../../core/planpoints';
import { blankLevel, isRoute, planRoutes, unitMm } from '../../core/floorplan';
import { mkLine } from '../../core/templates';
import { insideRoom, rectAt } from '../../core/roomplan';
import { addLevel, asideOf, dropLevel, dropTarget, ontoBlank, ontoImage, levelName, moveTarget, placeLimit, planOf, planStep, putPanel, putPoint, setCal, setLoop, setPoint, setRiser, snapTo, turnLevel } from '../../core/planedit';

const pt = (id: string, x: number, y: number, more: Partial<PlanPoint> = {}): PlanPoint => ({ id, k: 's', line: 'g', x, y, ...more });
const level = (more: Partial<PlanLevel> = {}): PlanLevel => ({ ...blankLevel('a', 'Этаж 1', 10, 8), ...more });
const plan = (...levels: PlanLevel[]): SitePlan => ({ levels });

describe('правка плана', () => {
  it('ставит точку внутрь листа и округляет место до десятой', () => {
    const p = putPoint(plan(level()), 0, pt('p', 1200.123, -5));
    expect(p.levels[0].pts).toEqual([pt('p', 1000, 0)]);
    expect(putPoint(plan(level()), 0, pt('p', 10.26, 900)).levels[0].pts[0]).toMatchObject({ x: 10.3, y: 800 });
  });

  it('не меняет исходный план', () => {
    const was = plan(level({ pts: [pt('p', 1, 1)] }));
    const copy = JSON.parse(JSON.stringify(was));
    putPoint(was, 0, pt('q', 5, 5));
    moveTarget(was, 0, { k: 'pt', id: 'p' }, 50, 50);
    dropTarget(was, 0, { k: 'pt', id: 'p' });
    expect(was).toEqual(copy);
  });

  it('щиток один на весь план: новое место убирает прежнее на любом этаже', () => {
    const p = putPanel(plan(level({ panels: [{ board: '', x: 1, y: 1, h: 1600 }] }), level({ id: 'b' })), 1, '', 300, 200);
    expect(p.levels[0].panels).toEqual([]);
    expect(p.levels[1].panels).toEqual([{ board: '', x: 300, y: 200, h: 1600 }]);
    expect(putPanel(p, 1, 'bath', 10, 10).levels[1].panels).toHaveLength(2);
  });

  it('двигает и убирает точку, щиток, коробку, стояк и концы отрезка', () => {
    const base = plan(level({ pts: [pt('p', 1, 1)], panels: [{ board: '', x: 5, y: 5 }], riser: [9, 9], cal: [0, 0, 100, 0, 1000] }));
    expect(moveTarget(base, 0, { k: 'pt', id: 'p' }, 40, 50).levels[0].pts[0]).toMatchObject({ x: 40, y: 50 });
    expect(moveTarget(base, 0, { k: 'panel', board: '' }, 40, 50).levels[0].panels[0]).toMatchObject({ x: 40, y: 50 });
    expect(moveTarget(base, 0, { k: 'riser' }, 40, 50).levels[0].riser).toEqual([40, 50]);
    expect(moveTarget(base, 0, { k: 'cal', end: 1 }, 40, 50).levels[0].cal).toEqual([0, 0, 40, 50, 1000]);
    const boxed = moveTarget(base, 0, { k: 'box', line: 'g' }, 40, 50);
    expect(boxed.levels[0].boxes).toEqual([{ line: 'g', x: 40, y: 50 }]);
    expect(moveTarget(boxed, 0, { k: 'box', line: 'g' }, 60, 50).levels[0].boxes).toEqual([{ line: 'g', x: 60, y: 50 }]);
    expect(dropTarget(boxed, 0, { k: 'box', line: 'g' }).levels[0].boxes).toEqual([]);
    expect(dropTarget(base, 0, { k: 'pt', id: 'p' }).levels[0].pts).toEqual([]);
    expect(dropTarget(base, 0, { k: 'panel', board: '' }).levels[0].panels).toEqual([]);
    expect(dropTarget(base, 0, { k: 'riser' }).levels[0]).not.toHaveProperty('riser');
    expect(dropTarget(base, 0, { k: 'cal', end: 0 }).levels[0]).not.toHaveProperty('cal');
  });

  it('коробка, поставленная вручную, одна на группу и переезжает на другой этаж', () => {
    const p = plan(level({ boxes: [{ line: 'g', x: 1, y: 1 }] }), level({ id: 'b' }));
    const n = moveTarget(p, 1, { k: 'box', line: 'g' }, 7, 7);
    expect(n.levels.map(l => l.boxes.length)).toEqual([0, 1]);
  });

  it('меняет точку и убирает пустые значения', () => {
    const p = plan(level({ pts: [pt('p', 1, 1, { h: 1100, n: 2, t: 'Чайник' })] }));
    expect(setPoint(p, 0, 'p', { h: undefined, n: 1, t: '  ' }).levels[0].pts[0]).toEqual(pt('p', 1, 1));
    expect(setPoint(p, 0, 'p', { k: 'l', line: 'z' }).levels[0].pts[0]).toMatchObject({ k: 'l', line: 'z', n: 2 });
    expect(setPoint(plan(level({ pts: [pt('p', 1, 1, { k: 'l', n: 12 })] })), 0, 'p', { k: 's' }).levels[0].pts[0].n).toBe(5);
  });

  it('помнит, какие группы идут шлейфом', () => {
    const on = setLoop(plan(level()), 'g', true);
    expect(on.loops).toEqual(['g']);
    expect(setLoop(on, 'g', true).loops).toEqual(['g']);
    expect(setLoop(on, 'g', false)).not.toHaveProperty('loops');
  });
});

describe('этажи и лист', () => {
  it('добавляет этажи до предела и даёт им разные названия', () => {
    let p = plan(level());
    for (let i = 0; i < 6; i++) p = addLevel(p, blankLevel('n' + i, levelName(p, true), 10, 8));
    expect(p.levels).toHaveLength(PLAN_LEVELS);
    expect(new Set(p.levels.map(l => l.name)).size).toBe(PLAN_LEVELS);
  });

  it('первый лист называется по объекту, следующие этажами', () => {
    expect(levelName(undefined, false)).toBe('Квартира');
    expect(levelName(undefined, true)).toBe('Этаж 1');
    expect(levelName(plan(level({ name: 'Квартира' })), false)).toBe('Этаж 2');
  });

  it('с новым этажом лист квартиры становится первым этажом, а своё название остаётся', () => {
    const two = blankLevel('b', 'Этаж 2', 10, 8);
    expect(addLevel(plan(level({ name: 'Квартира' })), two).levels.map(l => l.name)).toEqual(['Этаж 1', 'Этаж 2']);
    expect(addLevel(plan(level({ name: 'Низ' })), two).levels.map(l => l.name)).toEqual(['Низ', 'Этаж 2']);
  });

  it('убирает этаж, а без этажей плана нет', () => {
    const p = plan(level(), level({ id: 'b' }));
    expect(dropLevel(p, 0)?.levels.map(l => l.id)).toEqual(['b']);
    expect(dropLevel(plan(level()), 0)).toBeUndefined();
  });

  it('поворот на четверть сохраняет размеры в миллиметрах', () => {
    const lv = level({ ratio: 0.5, cal: [0, 0, 1000, 0, 10000], pts: [pt('p', 200, 100)], panels: [{ board: '', x: 1000, y: 500 }], riser: [0, 0], boxes: [{ line: 'g', x: 1000, y: 0 }] });
    const t = turnLevel(lv);
    expect(t.ratio).toBeCloseTo(2);
    expect(unitMm(t)).toBeCloseTo(5);
    expect(t.pts[0]).toMatchObject({ x: 800, y: 400 });
    expect(t.panels[0]).toMatchObject({ x: 0, y: 2000 });
    expect(t.riser).toEqual([1000, 0]);
    expect(t.boxes[0]).toMatchObject({ x: 1000, y: 2000 });
    const back = turnLevel(turnLevel(turnLevel(t)));
    expect(back.pts[0].x).toBeCloseTo(200);
    expect(back.pts[0].y).toBeCloseTo(100);
  });

  it('масштаб без длины остаётся отрезком без размера', () => {
    const p = setCal(plan(level({ cal: undefined })), 0, [1, 2, 3, 4, 0]);
    expect(p.levels[0].cal).toEqual([1, 2, 3, 4, 0]);
    expect(unitMm(p.levels[0])).toBe(0);
    expect(setRiser(p, 0, 2000, 5).levels[0].riser).toEqual([1000, 5]);
  });
});

describe('помощь при расстановке', () => {
  it('притягивает к соседям по вертикали и горизонтали, но не к самой точке', () => {
    const lv = level({ pts: [pt('p', 300, 100), pt('q', 500, 400)] });
    expect(snapTo(lv, 303, 396, 8)).toEqual({ x: 300, y: 400, gx: 300, gy: 400 });
    expect(snapTo(lv, 330, 250, 8)).toEqual({ x: 330, y: 250 });
    expect(snapTo(lv, 303, 250, 8, { k: 'pt', id: 'p' })).toEqual({ x: 303, y: 250 });
  });

  it('подсказывает следующий шаг: масштаб, щиток, стояк, точки', () => {
    const none = plan(level({ cal: undefined }));
    expect(planStep(none, 0, '')).toBe('scale');
    const scaled = plan(level());
    expect(planStep(scaled, 0, '')).toBe('panel');
    const ready = putPanel(scaled, 0, '', 1, 1);
    expect(planStep(ready, 0, '')).toBe('points');
    const two = addLevel(ready, blankLevel('b', 'Этаж 2', 10, 8));
    expect(planStep(two, 1, '')).toBe('riser');
    expect(planStep(setRiser(setRiser(two, 1, 5, 5), 0, 5, 5), 1, '')).toBe('points');
    expect(planStep(ready, 0, 'bath')).toBe('panel');
  });

  it('на первом этаже стояк нужен, только когда он уже отмечен на другом', () => {
    const two = addLevel(putPanel(plan(level()), 0, '', 1, 1), blankLevel('b', 'Этаж 2', 10, 8));
    expect(planStep(two, 0, '')).toBe('points');
    expect(planStep(setRiser(two, 1, 5, 5), 0, '')).toBe('riser');
  });

  it('говорит, когда точек больше предела', () => {
    const many = (n: number, line: string) => Array.from({ length: n }, (_x, i) => pt(line + i, 1, 1, { line }));
    expect(placeLimit(plan(level({ pts: many(3, 'g') })), 0, 'g')).toBeNull();
    expect(placeLimit(plan(level({ pts: many(PLAN_LINE_POINTS, 'g') })), 0, 'g')).toBe('line');
    expect(placeLimit(plan(level({ pts: many(PLAN_POINTS, 'z') })), 0, 'g')).toBe('level');
  });

  it('пустой план создаётся из одного листа', () => {
    expect(planOf(undefined, level()).levels).toHaveLength(1);
    expect(planOf(plan(level()), level({ id: 'b' })).levels).toHaveLength(2);
  });

  const full = (): PlanLevel => level({
    pts: [pt('p', 500, 780)], panels: [{ board: '', x: 5, y: 5 }], boxes: [{ line: 'g', x: 400, y: 700 }], riser: [900, 100],
    rooms: [{ id: 'r', name: 'Кухня', at: rectAt([100, 100, 900, 790]) }], gaps: [{ id: 'd', k: 'door', x: 500, y: 790, w: 80 }]
  });
  const group = { ...mkLine('Розетки', 'socket', 15, [['Чайник', 2000, 1]]), id: 'g' };
  const metres = (lv: PlanLevel): number => {
    const r = planRoutes(plan(lv), [group]).get('g');
    return isRoute(r) ? r.len + r.run.br.reduce((n, m) => n + m, 0) : 0;
  };

  it('снимок с другими сторонами не сплющивает план: точки в листе, длины прежние', () => {
    for (const ratio of [0.5, 0.8, 1.4]) {
      const next = { ...ontoImage(full(), ratio), img: 'new' };
      expect(next.ratio).toBe(ratio);
      expect(next.pts[0].y).toBeLessThanOrEqual(1000 * ratio);
      expect(insideRoom(next.rooms?.[0].at ?? [], next.pts[0].x, next.pts[0].y)).toBe(true);
      expect(next.gaps?.[0].y).toBeCloseTo(next.rooms?.[0].at[5] ?? 0, 0);
      expect(metres(next)).toBeCloseTo(metres(full()), 0);
    }
  });

  it('на чистый лист план переезжает в метрах, а если не помещается, просит лист больше', () => {
    const next = ontoBlank(full(), 20, 12);
    expect(next.lv).toBeDefined();
    if (!next.lv) return;
    expect(unitMm(next.lv)).toBe(20);
    expect(metres(next.lv)).toBeCloseTo(metres(full()), 0);
    expect((next.lv.gaps?.[0].w ?? 0) * 20).toBeCloseTo(800, 0);
    expect(ontoBlank(full(), 6, 6)).toEqual({ need: [9, 7.9] });
    expect(ontoBlank(level(), 6, 6).lv?.cal).toEqual([0, 0, 1000, 0, 6000]);
  });

  it('стены тянутся к углам комнат, а не к розеткам и щитку', () => {
    const lv = level({ pts: [pt('p', 503, 300)], panels: [{ board: '', x: 300, y: 402 }], rooms: [{ id: 'r', name: 'Кухня', at: rectAt([100, 100, 505, 600]) }] });
    expect(snapTo(lv, 504, 404, 5)).toMatchObject({ x: 503, y: 402 });
    expect(snapTo(lv, 504, 404, 5, undefined, true)).toEqual({ x: 505, y: 404, gx: 505 });
  });
});

describe('коробка на месте точки', () => {
  it('сдвигается туда, где свободно, а на свободном месте остаётся', () => {
    const row = [100, 136, 172].map(y => ({ x: 500, y }));
    expect(asideOf(row, 300, 136, 30)).toEqual([300, 136]);
    expect(asideOf(row, 500, 136, 30)).toEqual([530, 136]);
    expect(asideOf([...row, { x: 535, y: 136 }], 500, 136, 30)).toEqual([470, 136]);
    expect(asideOf([], 500, 136, 30)).toEqual([500, 136]);
  });
});
