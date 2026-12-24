import { describe, expect, it } from 'vitest';
import type { PlanLevel } from '../../core/planpoints';
import { normPlan } from '../../core/planpoints';
import { blankLevel } from '../../core/floorplan';
import { dropTarget, moveTarget, snapTo, tiltLevel, turnLevel } from '../../core/planedit';
import { addGap, addRoom, dropRoom, edgesOf, freeName, gapFrom, insideRoom, isFreeName, joinRect, mainRect, moveCorner, nameIn, nearWall, rectAt, reshapeRoom, resizeRoom, roomArea, roomAt, roomGaps, roomsArea, setGap, setRoom, wallReach } from '../../core/roomplan';

const kitchen = { id: 'k', name: 'Кухня', at: rectAt([100, 100, 400, 500]) };
const hall = { id: 'h', name: 'Коридор', at: rectAt([100, 512, 700, 620]) };
const level = (more: Partial<PlanLevel> = {}): PlanLevel => ({ ...blankLevel('a', 'Квартира', 10, 10), rooms: [kitchen, hall], ...more });
const doorway = (lv: PlanLevel, x = 250, y = 505, w = 80) => {
  const s = nearWall(lv, x, y, wallReach(lv));
  if (!s) throw new Error('no wall');
  return gapFrom('d', 'door', s, s.t, w);
};

describe('помещения на плане', () => {
  it('площадь считается по масштабу, точка внутри находит своё помещение', () => {
    expect(roomArea(kitchen.at, 10)).toBeCloseTo(12);
    expect(roomsArea(level())).toBeCloseTo(12 + 6.48);
    expect(roomAt(level(), 200, 200)?.id).toBe('k');
    expect(roomAt(level(), 200, 600)?.id).toBe('h');
    expect(roomAt(level(), 900, 900)).toBeUndefined();
  });

  it('присоединяет прямоугольник к помещению: получается Г-образный контур', () => {
    const l = joinRect(hall.at, [510, 615, 705, 800], 12);
    expect(l).toHaveLength(12);
    expect(roomArea(l ?? [], 10)).toBeCloseTo((600 * 108 + 190 * 180) / 10000);
    expect(insideRoom(l ?? [], 600, 750)).toBe(true);
    expect(insideRoom(l ?? [], 300, 750)).toBe(false);
  });

  it('не присоединяет то, что не касается помещения или касается углом', () => {
    expect(joinRect(hall.at, [800, 800, 900, 900], 5)).toBeNull();
    expect(joinRect(hall.at, [700, 620, 900, 900], 5)).toBeNull();
    expect(joinRect(hall.at, [100, 512, 100, 620], 5)).toBeNull();
  });

  it('угол тянет за собой две стены и не выворачивает помещение', () => {
    expect(moveCorner(kitchen.at, 2, 450, 520)).toEqual(rectAt([100, 100, 450, 520]));
    expect(moveCorner(kitchen.at, 0, 90, 80)).toEqual(rectAt([90, 80, 400, 500]));
    expect(moveCorner(kitchen.at, 0, 600, 80)).toBe(kitchen.at);
  });

  it('размеры прямоугольного помещения меняются от левого верхнего угла', () => {
    expect(resizeRoom(kitchen.at, 288, null)).toEqual(rectAt([100, 100, 388, 500]));
    const l = joinRect(hall.at, [510, 615, 705, 800], 12) ?? [];
    expect(resizeRoom(l, 100, 100)).toBe(l);
  });

  it('у каждой стены известна наружная сторона', () => {
    expect(edgesOf(kitchen.at).map(e => [e.x, e.y, e.len, e.nx, e.ny])).toEqual([[100, 100, 300, 0, -1], [400, 100, 400, 1, 0], [100, 500, 300, 0, 1], [100, 100, 400, -1, 0]]);
    expect(edgesOf(joinRect(hall.at, [510, 615, 705, 800], 12) ?? []).filter(e => e.uy === 1 && e.x === 510)[0].nx).toBe(-1);
  });
});

describe('двери и окна', () => {
  it('встают на ближайшую стену и видны из обеих комнат', () => {
    const lv = addGap(level(), doorway(level()));
    expect(lv.gaps?.[0]).toMatchObject({ k: 'door', w: 80, x: 250 });
    expect(roomGaps(lv, kitchen)).toHaveLength(1);
    expect(roomGaps(lv, hall)).toHaveLength(1);
    expect(nearWall(level(), 900, 900, wallReach(level()))).toBeNull();
  });

  it('не выходят за край стены и двигаются вдоль неё', () => {
    const lv = addGap(level(), doorway(level(), 110, 502));
    expect(lv.gaps?.[0].x).toBe(140);
    expect(setGap(lv, 'd', { w: 5000 }).gaps?.[0].w).toBeLessThanOrEqual(600);
    const moved = moveTarget({ levels: [lv] }, 0, { k: 'gap', id: 'd' }, 402, 300).levels[0].gaps?.[0];
    expect(moved).toMatchObject({ x: 400, y: 300, v: true });
  });

  it('едут за стеной, когда комнате правят угол или размер', () => {
    const one = level({ rooms: [kitchen] });
    const lv = addGap(one, doorway(one, 400, 300));
    const corner = moveTarget({ levels: [lv] }, 0, { k: 'corner', id: 'k', i: 1 }, 460, 100).levels[0];
    expect(corner.gaps).toMatchObject([{ x: 460, y: 300, w: 80, v: true }]);
    const size = reshapeRoom(lv, 'k', resizeRoom(kitchen.at, 250, null));
    expect(size.gaps).toMatchObject([{ x: 350, y: 300, v: true }]);
    const short = reshapeRoom(lv, 'k', resizeRoom(kitchen.at, null, 160));
    expect(short.gaps).toMatchObject([{ x: 400, y: 220, w: 80 }]);
    expect(roomGaps(short, short.rooms![0])).toHaveLength(1);
  });

  it('дверь на стене соседа остаётся на месте', () => {
    const lv = addGap(level(), doorway(level(), 250, 511));
    expect(lv.gaps?.[0].y).toBe(512);
    expect(reshapeRoom(lv, 'k', resizeRoom(kitchen.at, null, 380)).gaps).toEqual(lv.gaps);
  });

  it('поворот плана не мешает двери ехать за своей стеной', () => {
    const one = level({ rooms: [kitchen] });
    const lv = turnLevel(addGap(one, doorway(one, 400, 300)));
    const at = lv.rooms![0].at;
    const next = reshapeRoom(lv, 'k', resizeRoom(at, null, 260));
    expect(roomGaps(next, next.rooms![0])).toHaveLength(1);
  });

  it('проём исчезает, если его стена ушла внутрь помещения', () => {
    const one = level({ rooms: [kitchen] });
    const lv = addGap(one, doorway(one, 400, 300));
    const wide = joinRect(kitchen.at, [400, 100, 900, 500], 25)!;
    expect(reshapeRoom(lv, 'k', wide, { join: true }).gaps).toBeUndefined();
    const part = joinRect(kitchen.at, [400, 400, 900, 500], 25)!;
    expect(reshapeRoom(lv, 'k', part, { join: true }).gaps).toEqual(lv.gaps);
  });

  it('размер не выходит за край листа', () => {
    const next = reshapeRoom(level({ rooms: [kitchen] }), 'k', resizeRoom(kitchen.at, 5000, 5000));
    expect(next.rooms![0].at).toEqual(rectAt([100, 100, 1000, 1000]));
  });

  it('удаляются вместе с последним помещением у этой стены', () => {
    const lv = addGap(level(), doorway(level()));
    const one = dropRoom(lv, 'k');
    expect(one.gaps).toHaveLength(1);
    const none = dropRoom(one, 'h');
    expect(none.rooms).toBeUndefined();
    expect(none.gaps).toBeUndefined();
  });
});

describe('план с помещениями', () => {
  const find = (id: unknown) => (typeof id === 'string' ? id : undefined);

  it('сохраняется без потерь и отбрасывает испорченное', () => {
    const lv = addGap(level(), doorway(level()));
    expect(normPlan(JSON.parse(JSON.stringify({ levels: [lv] })), find)?.levels[0]).toEqual(lv);
    const bad = normPlan({ levels: [{ ...lv, rooms: [{ at: [1, 2, 3] }, { at: [0, 0, 50, 50, 50, 0, 0, 50] }, { at: 'x' }, kitchen], gaps: [{ k: 'hole', w: 5 }, { k: 'win', x: 1, y: 1, w: 'много' }] }] }, find);
    expect(bad?.levels[0].rooms).toEqual([kitchen]);
    expect(bad?.levels[0].gaps).toBeUndefined();
  });

  it('поворачивается вместе со снимком: площадь прежняя, дверь остаётся на стене', () => {
    let lv: PlanLevel = { ...addGap(level(), doorway(level())), ratio: 0.8, cal: [0, 0, 1000, 0, 10000] };
    const area = roomsArea(lv);
    lv = turnLevel(lv);
    expect(roomsArea(lv)).toBeCloseTo(area);
    expect(roomGaps(lv, lv.rooms?.[0] ?? kitchen)).toHaveLength(1);
    expect(lv.gaps?.[0].v).toBe(true);
    const back = turnLevel(turnLevel(turnLevel(lv)));
    back.rooms?.[0].at.forEach((v, i) => expect(v).toBeCloseTo(kitchen.at[i]));
  });

  it('углы цепляются за линии соседних помещений', () => {
    expect(snapTo(level(), 403, 700, 8, { k: 'corner', id: 'h', i: 0 })).toMatchObject({ x: 400, gx: 400 });
    expect(snapTo(level(), 403, 700, 8, { k: 'corner', id: 'k', i: 0 }).gx).toBeUndefined();
  });

  it('помещение удаляется с плана, имена не повторяются', () => {
    const p = dropTarget({ levels: [level()] }, 0, { k: 'room', id: 'k' });
    expect(p.levels[0].rooms).toEqual([hall]);
    const named = setRoom(addRoom(level(), { id: 'q', name: 'Помещение 3', at: rectAt([800, 100, 900, 200]) }), 'q', { name: 'Помещение 4' });
    expect(freeName(named)).toBe('Помещение 5');
  });

  it('название по умолчанию отличается от вписанного', () => {
    expect(isFreeName(freeName(level()))).toBe(true);
    expect(isFreeName('')).toBe(true);
    for (const own of ['Кухня', 'Помещение', 'Помещение для кота 2', 'Помещение 2а']) expect(isFreeName(own), own).toBe(false);
  });

  it('повторное название получает номер, на других этажах тоже', () => {
    const plan = { levels: [level(), { ...level(), id: 'b', rooms: [{ id: 'z', name: 'кухня 2', at: hall.at }] }] };
    expect(nameIn(plan, 'Спальня', 'x')).toBe('Спальня');
    expect(nameIn(plan, 'Кухня', 'x')).toBe('Кухня 3');
    expect(nameIn(plan, 'Кухня', 'k')).toBe('Кухня');
    expect(nameIn({ levels: [level()] }, 'Коридор', 'x')).toBe('Коридор 2');
  });

  it('выравнивание снимка переносит масштаб и точки', () => {
    const lv: PlanLevel = { ...blankLevel('a', 'Квартира', 10, 10), pts: [{ id: 'p', k: 's', line: 'g', x: 500, y: 500 }, { id: 'q', k: 's', line: 'g', x: 700, y: 500 }] };
    const next = tiltLevel(lv, 90, 1, 1);
    expect(next.pts[0]).toMatchObject({ x: 500, y: 500 });
    expect(next.pts[1]).toMatchObject({ x: 500, y: 700 });
    expect(next.cal?.[4]).toBe(10000);
  });
});

it('подпись стоит внутри самой большой части помещения', () => {
  expect(mainRect([0, 0, 400, 0, 400, 200, 0, 200])).toEqual([0, 0, 400, 200]);
  expect(mainRect([0, 0, 400, 0, 400, 100, 100, 100, 100, 200, 0, 200])).toEqual([0, 0, 400, 100]);
});
