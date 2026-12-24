import { describe, expect, it } from 'vitest';
import type { Line } from '../../core/types';
import type { PlanGap, PlanLevel, PlanPoint } from '../../core/planpoints';
import { isSimple, isSquare, normPlan } from '../../core/planpoints';
import { blankLevel, routeOf } from '../../core/floorplan';
import { dropTarget, moveTarget, snapTo, turnLevel } from '../../core/planedit';
import { fillPlan } from '../../core/planfill';
import { addCorner, addGap, dropCorner, edgesOf, gapFrom, gapWay, insideRoom, joinRect, mainBox, mainRect, moveFree, nearWall, rectAt, reshapeRoom, roomArea, roomGaps, wallReach } from '../../core/roomplan';
import { wallNet } from '../../core/wallnet';
import { mkLine } from '../../core/templates';

const tenth = (v: number) => Math.round(v * 10) / 10 || 0;
const turnAt = (deg: number, cx = 500, cy = 500) => (x: number, y: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [tenth(cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a)), tenth(cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a))];
};
const spin = (at: number[], deg: number): number[] => at.flatMap((v, k) => (k % 2 ? [] : turnAt(deg)(v, at[k + 1])));
const spinLevel = (lv: PlanLevel, deg: number): PlanLevel => {
  const go = turnAt(deg);
  const move = <T extends { x: number; y: number }>(p: T): T => { const [x, y] = go(p.x, p.y); return { ...p, x, y }; };
  const { gaps, ...rest } = lv;
  const next: PlanLevel = { ...rest, pts: lv.pts.map(move), panels: lv.panels.map(move), boxes: lv.boxes.map(move), rooms: lv.rooms?.map(r => ({ ...r, at: spin(r.at, deg) })) };
  return (gaps ?? []).reduce((q, g) => {
    const p = move(g);
    const s = nearWall(q, p.x, p.y, wallReach(q));
    if (!s) throw new Error('no wall');
    return addGap(q, gapFrom(g.id, g.k, s, s.t, g.w));
  }, next);
};

const slant = { id: 'k', name: 'Кухня', at: [100, 100, 500, 100, 300, 500, 100, 500] };
const level = (more: Partial<PlanLevel> = {}): PlanLevel => ({ ...blankLevel('a', 'Квартира', 10, 10), rooms: [slant], ...more });
const door = (lv: PlanLevel, x: number, y: number, w = 80, id = 'd'): PlanGap => {
  const s = nearWall(lv, x, y, wallReach(lv));
  if (!s) throw new Error('no wall');
  return gapFrom(id, 'door', s, s.t, w);
};
const find = (id: unknown) => (typeof id === 'string' ? id : undefined);

describe('контур помещения', () => {
  it('косой контур годится, пересечённый и вырожденный нет', () => {
    expect(isSimple(slant.at)).toBe(true);
    expect(isSimple([0, 0, 100, 0, 50, 80])).toBe(true);
    expect(isSimple([0, 0, 100, 100, 100, 0, 0, 100])).toBe(false);
    expect(isSimple([0, 0, 100, 0])).toBe(false);
    expect(isSimple([0, 0, 100, 0, 100, 0, 0, 100])).toBe(false);
    expect(isSimple([0, 0, 100, 0, 50, 0])).toBe(false);
    expect(isSimple([0, 0, 100, 0, 50, 0, 50, 100])).toBe(false);
    expect(isSimple([0, 0, 200, 0, 200, 100, 100, 0, 0, 100])).toBe(false);
    expect(isSimple(Array.from({ length: 25 }, (_x, k) => [500 + 400 * Math.cos(k / 4), 500 + 400 * Math.sin(k / 4)]).flat())).toBe(false);
  });

  it('прямые углы узнаются отдельно', () => {
    expect(isSquare(rectAt([0, 0, 10, 10]))).toBe(true);
    expect(isSquare(slant.at)).toBe(false);
    expect(isSquare([0, 0, 50, 0, 100, 0, 100, 100, 0, 100])).toBe(false);
  });

  it('сохраняется без потерь вместе с дверью, испорченный отбрасывается', () => {
    const lv = addGap(level(), door(level(), 400, 300));
    expect(lv.gaps).toHaveLength(1);
    expect(normPlan(JSON.parse(JSON.stringify({ levels: [lv] })), find)?.levels[0]).toEqual(lv);
    const bad = normPlan({ levels: [{ ...lv, rooms: [{ id: 'x', at: [0, 0, 100, 100, 100, 0, 0, 100] }, slant], gaps: [{ id: 'q', k: 'win', x: 1, y: 1, w: 5, a: 'много' }, { id: 'w', k: 'win', x: 1, y: 1, w: 5, a: 400 }, { id: 'e', k: 'win', x: 1, y: 1, w: 5, a: 30, v: true }] }] }, find);
    expect(bad?.levels[0].rooms).toEqual([slant]);
    expect(bad?.levels[0].gaps).toEqual([{ id: 'q', k: 'win', x: 1, y: 1, w: 5 }, { id: 'w', k: 'win', x: 1, y: 1, w: 5 }, { id: 'e', k: 'win', x: 1, y: 1, w: 5, v: true }]);
  });

  it('площадь и наружная сторона не зависят от поворота комнаты', () => {
    const l = joinRect(rectAt([300, 300, 700, 500]), [300, 480, 400, 700], 12) ?? [];
    const area = roomArea(l, 10);
    for (const deg of [0, 17, 45, 90, 123, 200, 333]) {
      const at = spin(l, deg);
      expect(roomArea(at, 10)).toBeCloseTo(area, 1);
      for (const e of edgesOf(at)) {
        const mid = [e.x + (e.ux * e.len) / 2, e.y + (e.uy * e.len) / 2];
        expect(insideRoom(at, mid[0] + e.nx * 3, mid[1] + e.ny * 3), deg + ' out').toBe(false);
        expect(insideRoom(at, mid[0] - e.nx * 3, mid[1] - e.ny * 3), deg + ' in').toBe(true);
        expect(Math.hypot(e.ux, e.uy)).toBeCloseTo(1);
        expect(e.ux > 0 || (e.ux === 0 && e.uy > 0)).toBe(true);
      }
    }
  });
});

describe('углы косой комнаты', () => {
  it('двигается один угол, остальные стоят', () => {
    expect(moveFree(slant.at, 2, 350, 480)).toEqual([100, 100, 500, 100, 350, 480, 100, 500]);
    expect(moveFree(slant.at, 2, 50, 50)).toBe(slant.at);
    expect(moveFree(slant.at, 2, 100, 500)).toBe(slant.at);
  });

  it('угол добавляется на стене и удаляется, треугольник остаётся последним', () => {
    const more = addCorner(rectAt([100, 100, 500, 500]), 1, 560, 300);
    expect(more).toEqual([100, 100, 500, 100, 560, 300, 500, 500, 100, 500]);
    expect(dropCorner(more, 2)).toEqual(rectAt([100, 100, 500, 500]));
    expect(dropCorner(slant.at, 0)).toEqual([500, 100, 300, 500, 100, 500]);
    expect(dropCorner([500, 100, 300, 500, 100, 500], 0)).toEqual([500, 100, 300, 500, 100, 500]);
    const full = Array.from({ length: 24 }, (_x, k) => [500 + 400 * Math.cos((k * Math.PI) / 12), 500 + 400 * Math.sin((k * Math.PI) / 12)]).flat();
    expect(addCorner(full, 0, 950, 550)).toBe(full);
  });

  it('на плане: свободный угол, середина стены и удаление угла', () => {
    const box = level({ rooms: [{ ...slant, at: rectAt([100, 100, 500, 500]) }] });
    const at = (lv: PlanLevel) => lv.rooms?.[0].at;
    expect(at(moveTarget({ levels: [box] }, 0, { k: 'corner', id: 'k', i: 2 }, 450, 480).levels[0])).toEqual(rectAt([100, 100, 450, 480]));
    expect(at(moveTarget({ levels: [box] }, 0, { k: 'corner', id: 'k', i: 2, free: true }, 450, 480).levels[0])).toEqual([100, 100, 500, 100, 450, 480, 100, 500]);
    const bent = moveTarget({ levels: [box] }, 0, { k: 'mid', id: 'k', i: 1 }, 560, 300);
    expect(at(bent.levels[0])).toEqual([100, 100, 500, 100, 560, 300, 500, 500, 100, 500]);
    expect(at(dropTarget(bent, 0, { k: 'corner', id: 'k', i: 2, free: true }).levels[0])).toEqual(rectAt([100, 100, 500, 500]));
  });

  it('свободный угол цепляется за линии своих соседних углов', () => {
    expect(snapTo(level(), 303, 104, 8, { k: 'corner', id: 'k', i: 2, free: true })).toMatchObject({ x: 303, y: 100 });
    expect(snapTo(level(), 303, 104, 8, { k: 'corner', id: 'k', i: 2 }).gy).toBeUndefined();
    expect(snapTo(level(), 303, 104, 8, { k: 'mid', id: 'k', i: 2 }).gy).toBe(100);
    expect(snapTo(level({ rooms: undefined }), 303, 104, 8, undefined, true, [310, 700, 900, 100])).toMatchObject({ x: 310, y: 100 });
  });
});

describe('двери и окна на косой стене', () => {
  it('встают вдоль стены и знают её наклон', () => {
    const g = door(level(), 400, 300);
    const [ux, uy] = gapWay(g);
    expect(g.v).toBeUndefined();
    expect(Math.abs(ux * -200 + uy * 400) / Math.hypot(200, 400)).toBeCloseTo(1, 4);
    expect(g).toMatchObject({ x: 400, y: 300, w: 80 });
    expect(roomGaps(addGap(level(), g), slant)).toHaveLength(1);
  });

  it('не выходят за край стены', () => {
    const g = door(level(), 498, 104, 100);
    const far = Math.hypot(g.x - 500, g.y - 100);
    expect(far).toBeCloseTo(50, 0);
  });

  it('видны из соседней комнаты и не путаются со стеной под другим углом', () => {
    const next = { id: 'h', name: 'Коридор', at: [512, 104, 900, 104, 900, 504, 312, 504] };
    const lv = level({ rooms: [slant, next] });
    const both = addGap(lv, door(lv, 402, 300));
    expect(roomGaps(both, slant)).toHaveLength(1);
    expect(roomGaps(both, next)).toHaveLength(1);
    const cross: PlanGap = { id: 'z', k: 'door', x: 400, y: 300, w: 80 };
    expect(roomGaps({ ...lv, gaps: [cross] }, slant)).toHaveLength(0);
  });

  it('едут за стеной, когда угол двигают, добавляют или убирают', () => {
    const lv = addGap(level(), door(level(), 400, 300));
    const moved = reshapeRoom(lv, 'k', moveFree(slant.at, 2, 380, 500));
    expect(roomGaps(moved, moved.rooms![0])).toHaveLength(1);
    expect(moved.gaps?.[0].a).not.toBe(lv.gaps?.[0].a);
    const split = reshapeRoom(lv, 'k', addCorner(slant.at, 1, 340, 420));
    expect(split.rooms?.[0].at).toHaveLength(10);
    expect(roomGaps(split, split.rooms![0])).toHaveLength(1);
    const back = reshapeRoom(split, 'k', dropCorner(split.rooms![0].at, 2));
    expect(roomGaps(back, back.rooms![0])).toHaveLength(1);
  });

  it('поворот плана на четверть четыре раза возвращает всё на место', () => {
    const lv = addGap(level(), door(level(), 400, 300));
    const one = turnLevel(lv);
    expect(roomGaps(one, one.rooms![0])).toHaveLength(1);
    const back = turnLevel(turnLevel(turnLevel(one)));
    expect(back.gaps?.[0].a).toBeCloseTo(lv.gaps![0].a!, 5);
    expect(back.gaps?.[0].x).toBeCloseTo(400);
  });
});

describe('место для подписи и света', () => {
  it('прямоугольник помещается внутрь косой комнаты', () => {
    for (const at of [slant.at, spin(rectAt([300, 400, 700, 500]), 45), [500, 100, 900, 500, 100, 500], spin(slant.at, 71)]) {
      const [l, t, r, b] = mainRect(at);
      expect((r - l) * (b - t)).toBeGreaterThan(roomArea(at, 1000) * 0.12);
      for (const [x, y] of [[l + 1, t + 1], [r - 1, t + 1], [r - 1, b - 1], [l + 1, b - 1], [(l + r) / 2, (t + b) / 2]]) expect(insideRoom(at, x, y)).toBe(true);
    }
  });

  it('длинная сторона повёрнутой комнаты идёт вдоль её стен', () => {
    const b = mainBox(spin(rectAt([300, 450, 700, 550]), 45));
    expect(b.w).toBeGreaterThan(360);
    expect(b.h).toBeGreaterThan(85);
    expect(Math.abs(b.ux * b.uy)).toBeCloseTo(0.5, 1);
    expect(b.x).toBeCloseTo(500, -1);
    expect(b.y).toBeCloseTo(500, -1);
    expect(mainBox(rectAt([300, 450, 700, 550]))).toEqual({ x: 500, y: 500, ux: 1, uy: 0, w: 400, h: 100 });
  });
});

const pt = (id: string, x: number, y: number): PlanPoint => ({ id, k: 's', line: 'g', x, y, h: 2700 });
const sockets: Line = { ...mkLine('Розетки', 'socket', 15, [['Чайник', 2000, 1]]), id: 'g' };
const run = (lv: PlanLevel) => {
  const r = routeOf({ levels: [lv], way: 'wall' }, [sockets], sockets);
  if ('gap' in r) throw new Error('gap ' + r.gap);
  return r;
};

describe('кабель вдоль косых стен', () => {
  const flat: PlanLevel = {
    ...blankLevel('lv', 'Квартира', 10, 10),
    panels: [{ board: '', x: 300, y: 400, h: 2700 }],
    rooms: [{ id: 'A', name: 'А', at: rectAt([300, 300, 490, 600]) }, { id: 'B', name: 'Б', at: rectAt([502, 300, 700, 600]) }]
  };

  it('длина вдоль стен не меняется, если всю квартиру повернуть', () => {
    for (const pts of [[pt('a', 490, 400)], [pt('a', 700, 400)], [pt('a', 700, 400), pt('b', 490, 500), pt('c', 400, 330)]]) {
      const base = run({ ...flat, pts });
      const total = (r: typeof base) => r.len + r.run.br.reduce((s, m) => s + m, 0);
      for (const deg of [12, 30, 45, 77]) {
        const r = run(spinLevel({ ...flat, pts }, deg));
        expect(r.part, 'поворот ' + deg).toBeUndefined();
        expect(Math.abs(total(r) - total(base)), 'поворот ' + deg).toBeLessThan(0.35);
      }
    }
  });

  it('нарисованная трасса той же длины, что посчитанная, поэтому стены она не срезает', () => {
    const drawn = (pts: number[]) => pts.reduce((d, _v, k) => (k % 2 || k < 2 ? d : d + Math.hypot(pts[k] - pts[k - 2], pts[k + 1] - pts[k - 1])), 0);
    const spots: [number, number][] = [[300, 400], [420, 303], [488, 520], [505, 330], [600, 598], [698, 420]];
    for (const deg of [0, 7, 12, 30, 45, 77]) {
      const go = turnAt(deg);
      const at = spots.map(q => go(...q));
      const net = wallNet(spinLevel({ ...flat, pts: spots.map((q, k) => pt('p' + k, ...q)) }, deg));
      at.forEach((a, i) => at.slice(i + 1).forEach(b => {
        const way = net?.path(a, b);
        expect(way, 'поворот ' + deg).toBeTruthy();
        if (way) expect(Math.abs(drawn(way.pts) - way.d), 'поворот ' + deg + ': ' + way.pts).toBeLessThan(1);
      }));
    }
  });

  it('по косой стене считается её настоящая длина', () => {
    const lv = level({ panels: [{ board: '', x: 500, y: 100, h: 2700 }], pts: [pt('a', 300, 500)] });
    expect(run(lv).len).toBeCloseTo(Math.hypot(200, 400) / 100, 1);
  });

  it('кабель через стену стоит дороже, но проходит между комнатами с почти параллельными стенами', () => {
    const next = { id: 'h', name: 'Коридор', at: [514, 100, 900, 100, 900, 500, 310, 500] };
    const lv = level({ rooms: [slant, next], panels: [{ board: '', x: 100, y: 300, h: 2700 }], pts: [pt('a', 900, 300)] });
    const r = run(lv);
    expect(r.part).toBeUndefined();
    expect(r.len).toBeGreaterThan(8);
    expect(r.len).toBeLessThan(13);
  });
});

describe('точки в косой комнате', () => {
  const lines: Line[] = [
    { ...mkLine('Свет', 'light', 15, [['Светильники', 60, 2]]), id: 'l', zone: 'Комнаты' },
    { ...mkLine('Розетки', 'socket', 15, [['Приборы', 2000, 1]]), id: 's', zone: 'Комнаты' }
  ];
  const flat: PlanLevel = { ...blankLevel('lv', 'Квартира', 12, 12), rooms: [{ id: 'A', name: 'Гостиная', at: rectAt([300, 350, 700, 650]) }, { id: 'B', name: 'Спальня', at: rectAt([300, 662, 700, 850]) }] };
  const withDoor = addGap(flat, door(flat, 500, 656, 70));

  it('в повёрнутой квартире стоят те же точки, все внутри комнат и у стен', () => {
    const base = fillPlan({ levels: [withDoor] }, 0, lines).plan.levels[0].pts;
    const count = (pts: PlanPoint[]) => ['s', 'w', 'l'].map(k => pts.filter(p => p.k === k).length);
    for (const deg of [20, 45, 70, 110]) {
      const lv = spinLevel(withDoor, deg);
      const f = fillPlan({ levels: [lv] }, 0, lines);
      const pts = f.plan.levels[0].pts;
      expect(count(pts), 'поворот ' + deg).toEqual(count(base));
      expect(f.miss).toEqual([]);
      for (const p of pts) expect(lv.rooms?.some(r => insideRoom(r.at, p.x, p.y)), p.k + ' ' + deg).toBe(true);
    }
  });
});
