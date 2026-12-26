import { describe, expect, it } from 'vitest';
import type { PlanGap, PlanLevel, PlanRoom } from '../../core/planpoints';
import { normPlan } from '../../core/planpoints';
import { blankLevel } from '../../core/floorplan';
import { flatFor } from '../../core/flat3d';
import { rectAt } from '../../core/roomplan';
import { sidesOf } from '../../core/plansize';
import { WARES, clashOf, cornersOf, furnishFlat, passable, placeNew, snapItem, toPlan } from '../../core/furnish';
import { NO_STEPS, STEPS_MAX, dressingOf, remember, stepBack, stepOn, wear, withBody, withItems, withSkin } from '../../core/flatedit';
import { bakeLight, lightAt, lightsOf, sunOf } from '../../core/flatlight';
import { meshOf } from '../../core/flatmesh';
import { FOV_TOP, TOP_PITCH, clearWay, fitOrbit, orbitCam, pickItem, project, rulerSpot, standIn } from '../../core/flatcam';
import { insideRoom } from '../../core/roomplan';

const rooms: PlanRoom[] = [
  { id: 'l', name: 'Гостиная', at: rectAt([100, 100, 560, 480]) },
  { id: 'b', name: 'Спальня', at: rectAt([572, 100, 900, 480]) },
  { id: 'h', name: 'Прихожая', at: rectAt([100, 492, 560, 640]) },
  { id: 'k', name: 'Кухня', at: rectAt([572, 492, 900, 800]) },
  { id: 'w', name: 'Санузел', at: rectAt([100, 652, 330, 860]) }
];
const gaps: PlanGap[] = [
  { id: 'e', k: 'door', x: 100, y: 560, w: 90, v: true, o: 1 },
  { id: 'd1', k: 'door', x: 300, y: 486, w: 80, o: 3 },
  { id: 'd2', k: 'door', x: 566, y: 440, w: 80, v: true, o: 1 },
  { id: 'd3', k: 'door', x: 566, y: 570, w: 80, v: true, o: 1 },
  { id: 'd4', k: 'door', x: 220, y: 646, w: 70, o: 3 },
  { id: 'w1', k: 'win', x: 320, y: 100, w: 180 },
  { id: 'w2', k: 'win', x: 736, y: 100, w: 150 },
  { id: 'w3', k: 'win', x: 900, y: 650, w: 150, v: true }
];
const level = (more: Partial<PlanLevel> = {}): PlanLevel => ({ ...blankLevel('lv', 'Квартира', 10, 10), rooms, gaps, out: 400, ...more });
const flat = (more: Partial<PlanLevel> = {}) => flatFor({ levels: [level(more)] }, 0, [])!;

describe('размеры 3D', () => {
  it('стены совпадают с планом до сантиметра', () => {
    const f = flat();
    rooms.forEach((r, i) => {
      const got = f.walls.filter(w => w.room === i).map(w => w.len).sort((a, b) => a - b);
      const plan = sidesOf(r.at, 10).map(v => v / 1000).sort((a, b) => a - b);
      expect(got).toHaveLength(plan.length);
      got.forEach((v, k) => expect(Math.abs(v - plan[k])).toBeLessThan(0.01));
    });
  });
});

describe('мебель', () => {
  const f = flat();
  const got = furnishFlat(f);

  it('в каждой комнате стоит своё, ничего не пересекается, двери и проходы свободны', () => {
    const kinds = (i: number) => got.filter(b => insideRoom(f.rooms[i].at.flat(), ...b.at)).map(b => b.k);
    expect(kinds(0)).toEqual(expect.arrayContaining(['sofa', 'tv']));
    expect(kinds(1)).toEqual(expect.arrayContaining(['bed', 'wardrobe']));
    expect(kinds(3)).toEqual(expect.arrayContaining(['sink', 'stove', 'fridge']));
    expect(kinds(4)).toEqual(expect.arrayContaining(['toilet', 'basin']));
    got.forEach((b, i) => expect(clashOf(f, b, got.filter((_q, k) => k !== i)), b.k).toBeNull());
    f.rooms.forEach((_r, i) => expect(passable(f, i, got)).toBe(true));
  });

  it('расставляется одинаково каждый раз и второй раз не удваивается', () => {
    expect(furnishFlat(flat())).toEqual(got);
    const full = flat({ items: got.map((b, i) => toPlan(f, b, 'i' + i)) });
    expect(furnishFlat(full, 1).filter(b => b.k === 'bed')).toHaveLength(0);
  });

  it('сохранённый предмет стоит на том же месте и тех же размеров', () => {
    const plan = normPlan({ levels: [level({ items: got.map((b, i) => toPlan(f, b, 'i' + i)) })] }, () => undefined)!;
    flatFor(plan, 0, [])!.items.forEach((q, i) => {
      expect(Math.hypot(q.at[0] - got[i].at[0], q.at[1] - got[i].at[1])).toBeLessThan(0.01);
      expect([q.w, q.d, q.h].map(v => v.toFixed(2))).toEqual([got[i].w, got[i].d, got[i].h].map(v => v.toFixed(2)));
    });
  });

  it('предмет у стены встаёт к ней спиной, новый ставится на свободное место', () => {
    const b = { ...placeNew(f, 1, 'dresser'), at: [f.rooms[1].mid[0], f.rooms[1].mid[1] - 1.3] as [number, number] };
    const s = snapItem(f, b, []);
    expect(clashOf(f, s, [])).not.toBe('wall');
    const wall = f.walls.filter(w => w.room === 1).map(w => Math.min(...cornersOf(s).map(([x, z]) => (x - w.a[0]) * w.n[0] + (z - w.a[1]) * w.n[1])));
    expect(Math.min(...wall.map(Math.abs))).toBeLessThan(0.03);
    expect(clashOf(f, placeNew(f, 0, 'chair'), [])).toBeNull();
    expect(clashOf(f, { ...b, at: [50, 50] }, [])).toBe('wall');
    const table = { ...placeNew(f, 0, 'table'), a: 0 };
    const seat = { ...placeNew(f, 0, 'seat'), a: Math.PI, at: [table.at[0], table.at[1] + table.d / 2 + 0.05] as [number, number] };
    expect(clashOf(f, seat, [table])).toBeNull();
    expect(clashOf(f, table, [seat])).toBeNull();
    expect(clashOf(f, { ...seat, at: table.at }, [table])).toBe('item');
    Object.values(WARES).forEach(w => expect(w.name).not.toBe(''));
  });
});

describe('правка мебели и отделки', () => {
  it('отмена и повтор возвращают мебель и отделку, старые шаги забываются', () => {
    const lv = level();
    const f = flat();
    const first = dressingOf(lv);
    const next = withSkin(withBody(first, f, 'a', placeNew(f, 0, 'chair')), 'l', { f: 'walnut', c: 'blue' });
    const steps = remember(NO_STEPS, first);
    const after = { ...lv, ...wear(lv, next) };
    expect(after.items).toHaveLength(1);
    expect(after.rooms![0]).toMatchObject({ f: 'walnut', c: 'blue', at: rooms[0].at });
    const back = stepBack(steps, dressingOf(after))!;
    const was = { ...after, ...wear(after, back.to) };
    expect(was.items ?? []).toHaveLength(0);
    expect(was.rooms![0].f).toBeUndefined();
    const again = stepOn(back.steps, dressingOf(was))!;
    expect(wear(was, again.to).items).toHaveLength(1);
    expect(stepBack(NO_STEPS, first)).toBeNull();
    expect(stepOn(NO_STEPS, first)).toBeNull();
    expect(withItems(next, []).items).toHaveLength(0);
    let many = NO_STEPS;
    for (let i = 0; i < STEPS_MAX + 5; i++) many = remember(many, first);
    expect(many.past).toHaveLength(STEPS_MAX);
  });
});

describe('свет', () => {
  it('у окна светлее, чем в глубине, солнце следует за севером', () => {
    const f = flat();
    const lit = lightsOf(f)[0];
    const [x, z] = f.rooms[0].mid;
    expect(lightAt(lit, [x, 0, z - 1.5], [0, 1, 0])[0]).toBeGreaterThan(lightAt(lit, [x, 0, z + 1.5], [0, 1, 0])[0]);
    const [a, b] = [sunOf('day'), sunOf('day', Math.PI)];
    expect(a[1]).toBeGreaterThan(0.2);
    expect(a[2] * b[2]).toBeLessThan(0);
  });

  it('свет посчитан для каждой вершины', () => {
    const f = flat();
    const m = meshOf(f, () => 'socket', () => 0);
    bakeLight(f, m);
    m.forEach(p => expect(p.data.every(Number.isFinite)).toBe(true));
  });
});

describe('камера', () => {
  it('план целиком помещается в кадр и стоит посередине', () => {
    const f = flat();
    for (const aspect of [0.6, 1, 2]) {
      for (const [pitch, fov] of [[-0.95, undefined], [TOP_PITCH, FOV_TOP]] as const) {
        const o = fitOrbit(f, aspect, 0.5, pitch, fov);
        const seen = f.walls.map(w => project(orbitCam(o, fov), aspect, [w.a[0], 0, w.a[1]]));
        seen.forEach(([x, y, z]) => {
          expect(Math.abs(x)).toBeLessThan(1);
          expect(Math.abs(y)).toBeLessThan(1);
          expect(z).toBeGreaterThan(0);
        });
        expect(Math.max(...seen.map(p => Math.max(Math.abs(p[0]), Math.abs(p[1]))))).toBeGreaterThan(0.5);
      }
    }
  });

  it('внутри человек стоит в комнате и не в мебели, шаг упирается в предметы', () => {
    const f = flat();
    const full = flat({ items: furnishFlat(f).map((b, i) => toPlan(f, b, 'i' + i)) });
    full.rooms.forEach((r, i) => {
      const s = standIn(full, i);
      expect(insideRoom(r.at.flat(), ...s.at), r.name).toBe(true);
      full.items.filter(q => q.k !== 'rug').forEach(q => expect(insideRoom(cornersOf(q).flat(), ...s.at), r.name + ' ' + q.k).toBe(false));
    });
    const bed = full.items.find(q => q.k === 'bed')!;
    expect(clearWay(full, standIn(full, 1).at, bed.at)).toBe(false);
  });

  it('нажатие находит предмет, линейка попадает в угол комнаты', () => {
    const f = flat();
    const full = flat({ items: furnishFlat(f).map((b, i) => toPlan(f, b, 'i' + i)) });
    const cam = orbitCam(fitOrbit(full, 1, 0, TOP_PITCH, FOV_TOP), FOV_TOP);
    const bed = full.items.find(q => q.k === 'bed')!;
    const [x, y] = project(cam, 1, [bed.at[0], 0.4, bed.at[1]]);
    expect(pickItem(full, cam, 1, x, y)?.item.id).toBe(bed.id);
    const [cx, cz] = full.rooms[0].at[0];
    const [px, py] = project(cam, 1, [cx, 0, cz]);
    const spot = rulerSpot(full, cam, 800, 800, ((px + 1) / 2) * 800 + 2, ((1 - py) / 2) * 800 + 2, true)!;
    expect(Math.hypot(spot[0] - cx, spot[2] - cz)).toBeLessThan(0.01);
  });
});
