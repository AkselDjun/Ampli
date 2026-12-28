import { describe, expect, it } from 'vitest';
import type { Line } from '../../core/types';
import type { PlanLevel, PlanPoint, SitePlan, Swing } from '../../core/planpoints';
import type { Rect } from '../../core/roomplan';
import type { Flat3, V2, V3 } from '../../core/flat3d';
import { rectAt } from '../../core/roomplan';
import { flatOf, middleOf } from '../../core/flat3d';
import { EYE, canStand, clearWay, facesEye, fitOrbit, hitWall, lowered, nearStand, orbitCam, panOrbit, pickMark, pickRoom, project, rayOf, roomIn, seen, standAt, standIn, turnOrbit, walkTo, zoomOrbit } from '../../core/flatcam';
import { meshOf, triangles } from '../../core/flatmesh';
import { AT, STRIDE } from '../../core/flatpen';
import type { Layer, Piece } from '../../core/flatpen';
import { planRoutes, isRoute } from '../../core/floorplan';
import { mkLine } from '../../core/templates';

const room = (id: string, name: string, box: Rect) => ({ id, name, at: rectAt(box) });
const line = (id: string, more: Partial<Line> = {}): Line => ({ ...mkLine('Розетки ' + id, 'socket', 10, [['Чайник', 2000, 1]]), id, ...more });
const pt = (id: string, x: number, y: number, more: Partial<PlanPoint> = {}): PlanPoint => ({ id, k: 's', line: 'a', x, y, ...more });
const level = (more: Partial<PlanLevel> = {}): PlanLevel => ({
  id: 'lv', name: 'Квартира', ratio: 0.7, cal: [0, 0, 1000, 0, 10000], ceil: 2700, boxes: [],
  panels: [{ board: '', x: 100, y: 250 }],
  rooms: [room('k', 'Кухня', [100, 100, 500, 400]), room('b', 'Ванная', [515, 100, 900, 400])],
  gaps: [{ id: 'd', k: 'door', x: 507, y: 250, w: 80, v: true }, { id: 'w', k: 'win', x: 300, y: 95, w: 140 }],
  pts: [pt('p1', 300, 400), pt('p2', 700, 100, { h: 1100, n: 2 }), pt('p3', 300, 250, { k: 'l' })],
  ...more
});
const flat = (more: Partial<PlanLevel> = {}, lines: Line[] = [line('a')], extra: Partial<SitePlan> = {}): Flat3 => flatOf({ levels: [level(more)], ...extra }, 0, lines) as Flat3;
const mark = (f: Flat3, id: string) => f.marks.find(m => m.id === id) as Flat3['marks'][number];
const near = (a: readonly number[], b: readonly number[], d = 2) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], d));

describe('квартира в объёме: размеры берутся с плана', () => {
  it('без масштаба или без комнат строить нечего', () => {
    expect(flatOf({ levels: [level({ cal: undefined })] }, 0, [])).toBeNull();
    expect(flatOf({ levels: [level({ rooms: undefined })] }, 0, [])).toBeNull();
    expect(flatOf({ levels: [level()] }, 3, [])).toBeNull();
  });

  it('комнаты в метрах, начало координат в середине квартиры', () => {
    const f = flat();
    expect(f.size).toEqual([8, 3]);
    expect(f.h).toBe(2.7);
    expect(f.rooms.map(r => [r.name, r.wet])).toEqual([['Кухня', false], ['Ванная', true]]);
    expect(f.rooms[0].area).toBeCloseTo(12, 2);
    near(f.rooms[0].at.flat(), [-4, -1.5, 0, -1.5, 0, 1.5, -4, 1.5]);
  });

  it('каждая стена смотрит внутрь своей комнаты, общая тоньше наружной', () => {
    const f = flat();
    f.walls.forEach(w => {
      const m = f.rooms[w.room].mid;
      expect((m[0] - w.a[0]) * w.n[0] + (m[1] - w.a[1]) * w.n[1]).toBeGreaterThan(0);
    });
    const shared = f.walls.filter(w => !w.out);
    expect(shared.map(w => w.room)).toEqual([0, 1]);
    shared.forEach(w => expect(w.thick).toBeCloseTo(0.15, 2));
  });

  it('дверь от пола 2,1 м, окно от 0,9 до 2,3 м, вписанная высота важнее', () => {
    const holes = (f: Flat3, id: string) => f.walls.flatMap(w => w.holes).filter(q => q.id === id).map(q => [q.y0, q.y1]);
    expect(holes(flat(), 'd')).toEqual([[0, 2.1], [0, 2.1]]);
    expect(holes(flat(), 'w')).toEqual([[0.9, 2.3]]);
    const own = flat({ gaps: [{ id: 'w', k: 'win', x: 300, y: 95, w: 140, h: 1600, b: 300 }] });
    expect(holes(own, 'w')[0][0]).toBeCloseTo(0.3);
    expect(holes(own, 'w')[0][1]).toBeCloseTo(1.9);
  });

  it('точка стоит на стене на своей высоте, светильник на потолке', () => {
    const f = flat();
    near(mark(f, 'p1').at, [-2, 0.3, 1.5]);
    near(mark(f, 'p2').at, [2, 1.1, -1.5]);
    near(mark(f, 'p3').at, [-2, 2.7, 0]);
    expect(mark(f, 'p2')).toMatchObject({ room: 1, n: 2 });
    expect(mark(f, 'p3')).toMatchObject({ room: 0, wall: -1 });
    expect(mark(f, 'panel:')).toMatchObject({ k: 'panel', h: 1.5, room: 0 });
  });

  it('кабель спускается к каждой точке и к щитку, длина по потолку та же, что в трассе', () => {
    const lines = [line('a')];
    const plan: SitePlan = { levels: [level()] };
    const f = flatOf(plan, 0, lines) as Flat3;
    const downs = f.cables.filter(c => c.wall >= 0).map(c => c.pts[c.pts.length - 1]);
    ['p1', 'p2', 'panel:'].forEach(id => expect(downs.some(p => Math.hypot(p[0] - mark(f, id).at[0], p[1] - mark(f, id).h, p[2] - mark(f, id).at[2]) < 0.05)).toBe(true));
    const r = planRoutes(plan, lines).get('a');
    const legs = isRoute(r) ? r.legs.reduce((s, g) => s + g.pts.reduce((q, _v, k, all) => (k % 2 || k < 2 ? q : q + Math.hypot(all[k] - all[k - 2], all[k + 1] - all[k - 1])), 0), 0) / 100 : 0;
    const top = f.cables.filter(c => c.wall < 0 && c.pts.every(p => p[1] === c.pts[0][1])).reduce((s, c) => s + c.pts.slice(1).reduce((q, p, k) => q + Math.hypot(p[0] - c.pts[k][0], p[2] - c.pts[k][2]), 0), 0);
    expect(legs).toBeGreaterThan(5);
    expect(top).toBeGreaterThan(legs - 0.01);
    expect(top).toBeLessThan(legs + 0.6);
  });

  it('при прокладке по полу кабель лежит внизу и поднимается к точке', () => {
    const f = flat({}, [line('a')], { way: 'floor' });
    const flatRuns = f.cables.filter(c => c.wall < 0 && c.pts.length > 1);
    expect(flatRuns.every(c => c.pts[0][1] < 0.05)).toBe(true);
    expect(f.cables.some(c => c.wall === mark(f, 'p1').wall && c.pts[0][1] < c.pts[1][1])).toBe(true);
  });

  it('точки и щитки удалённых групп пропускаются', () => {
    const f = flat({ pts: [pt('p1', 300, 400, { line: 'gone' })], panels: [{ board: 'gone', x: 100, y: 250 }] });
    expect(f.marks).toEqual([]);
    expect(f.cables).toEqual([]);
  });

  it('середина Г-образной комнаты лежит внутри неё', () => {
    const at: V2[] = [[0, 0], [6, 0], [6, 1], [1, 1], [1, 5], [0, 5]];
    const f = { rooms: [{ at }] } as unknown as Flat3;
    expect(roomIn(f, ...middleOf(at))).toBe(0);
  });
});

describe('взгляд и ходьба', () => {
  it('квартира целиком помещается в кадр телефона и компьютера', () => {
    const f = flat();
    [0.5, 1, 2.4].forEach(aspect => {
      const c = orbitCam(fitOrbit(f, aspect));
      f.rooms.flatMap(r => r.at).forEach(([x, z]) => [0, f.h].forEach(y => {
        const p = project(c, aspect, [x, y, z]);
        expect(Math.max(Math.abs(p[0]), Math.abs(p[1]))).toBeLessThan(1);
        expect(p[2]).toBeGreaterThan(0);
      }));
    });
  });

  it('луч через точку экрана возвращает ту же точку комнаты', () => {
    const c = orbitCam(fitOrbit(flat(), 1.5));
    const p: V3 = [-2, 0, 0.5];
    const [x, y, z] = project(c, 1.5, p);
    const d = rayOf(c, 1.5, x, y);
    const len = Math.hypot(p[0] - c.eye[0], p[1] - c.eye[1], p[2] - c.eye[2]);
    near([c.eye[0] + d[0] * len, c.eye[1] + d[1] * len, c.eye[2] + d[2] * len], p, 4);
    expect(z).toBeGreaterThan(0);
  });

  it('поворот, приближение и сдвиг остаются в пределах', () => {
    const f = flat();
    const o = fitOrbit(f, 1);
    expect(turnOrbit(o, 1, 9).pitch).toBe(-0.35);
    expect(turnOrbit(o, 1, -9).pitch).toBe(-1.5);
    expect(zoomOrbit(o, 0.0001, o.dist).dist).toBe(2.5);
    expect(zoomOrbit(o, 1000, o.dist).dist).toBeCloseTo(o.dist * 1.6);
    const far = panOrbit(o, 500, 0, f).to;
    expect(Math.abs(far[0])).toBeLessThanOrEqual(4);
    expect(Math.abs(far[2])).toBeLessThanOrEqual(1.5);
  });

  it('дверь без указанной стороны рисуется с полотном, проём без двери остаётся пустым', () => {
    const doors = (o?: Swing) => flat({ gaps: [{ id: 'd', k: 'door', x: 507, y: 250, w: 80, v: true, ...(o === undefined ? {} : { o }) }] });
    expect(doors().gaps[0].o).toBeGreaterThan(0);
    expect(doors(0).gaps[0].o).toBe(0);
    const wood = (f: Flat3) => meshOf(f, () => 'socket', () => 0).filter(p => p.layer === 'item' && p.paint === 'door').reduce((n, p) => n + p.n, 0);
    expect(wood(doors())).toBeGreaterThan(wood(doors(0)));
    expect(wood(flat({ gaps: [{ id: 'd', k: 'door', x: 507, y: 250, w: 140, v: true, o: 1 }] }))).toBeGreaterThan(wood(doors(1)));
  });

  it('на виде сверху окна и двери закрывают срез стены своим цветом', () => {
    const cut = (gaps: PlanLevel['gaps']) => meshOf(flat({ gaps }), () => 'socket', () => 0).filter(p => p.layer === 'cut').map(p => p.paint).sort();
    expect(cut([{ id: 'w', k: 'win', x: 300, y: 95, w: 140 }])).toEqual(['top', 'water']);
    expect(cut([{ id: 'd', k: 'door', x: 507, y: 250, w: 80, v: true }])).toEqual(['door', 'top']);
    expect(cut([{ id: 'e', k: 'door', x: 100, y: 250, w: 90, v: true }])).toEqual(['entry', 'top']);
  });

  it('через дверь в толстой стене проходят насквозь, через закрытую входную не выйти', () => {
    const f = flat({ rooms: [room('k', 'Кухня', [100, 100, 500, 400]), room('b', 'Ванная', [540, 100, 900, 400]), room('c', 'Кладовая', [515, 410, 900, 500])],
      gaps: [{ id: 'd', k: 'door', x: 500, y: 250, w: 80, v: true }, { id: 'e', k: 'door', x: 100, y: 250, w: 90, v: true }] });
    const [a, b] = [f.rooms[0].mid, f.rooms[1].mid];
    const to = walkTo(f, a, [b[0], a[1]]);
    expect(f.rooms[roomIn(f, ...to)]?.name).toBe('Ванная');
    const out = walkTo(f, a, [a[0] - 6, a[1]]);
    expect(f.rooms[roomIn(f, ...out)]?.name).toBe('Кухня');
  });

  it('сквозь стену не пройти, через дверь можно', () => {
    const f = flat();
    const blocked = walkTo(f, [-1, 1], [2, 1]);
    expect(blocked[0]).toBeLessThan(0);
    const through = walkTo(f, [-1, 0], [2, 0]);
    expect(through[0]).toBeCloseTo(2, 1);
    expect(roomIn(f, ...through)).toBe(1);
    expect(clearWay(f, [-1, 0], [2, 0])).toBe(true);
    expect(clearWay(f, [-1, 1], [2, 1])).toBe(false);
    expect(canStand(f, 9, 9)).toBe(false);
    expect(nearStand(f, [9, 9])).toBeNull();
    const corner = nearStand(f, [-3.95, -1.45]) as V2;
    expect(canStand(f, ...corner)).toBe(true);
  });

  it('в узкой комнате, где отступ от стен не выдержать, тоже можно стоять', () => {
    const f = flat({ rooms: [room('n', 'Ниша', [100, 100, 140, 400])], gaps: undefined, pts: [], panels: [] });
    expect(canStand(f, ...f.rooms[0].mid)).toBe(true);
  });

  it('войти можно в каждую комнату, взгляд направлен на стену с точками', () => {
    const f = flat();
    f.rooms.forEach((_r, i) => {
      const s = standIn(f, i);
      expect(roomIn(f, ...s.at)).toBe(i);
      const best = f.walls.findIndex((w, k) => w.room === i && f.marks.some(m => m.wall === k));
      const hit = hitWall(f, [s.at[0], EYE, s.at[1]], [Math.sin(s.yaw), 0, -Math.cos(s.yaw)]);
      expect(hit && f.walls[hit.wall].room).toBe(i);
      expect(best).toBeGreaterThanOrEqual(0);
    });
  });

  it('«Подойти» ставит в той же комнате перед точкой, и она видна в середине экрана', () => {
    const f = flat();
    f.marks.filter(m => m.k !== 'box').forEach(m => {
      const s = standAt(f, m);
      expect(s && roomIn(f, ...s.at)).toBe(m.room);
      if (!s) return;
      const [x, y, z] = project({ eye: [s.at[0], EYE, s.at[1]], yaw: s.yaw, pitch: s.pitch, fov: 1.15 }, 1, m.at);
      expect(z).toBeGreaterThan(0);
      expect(Math.abs(x)).toBeLessThan(0.1);
      expect(Math.abs(y)).toBeLessThan(0.35);
    });
    expect(standAt(f, { ...mark(f, 'p1'), room: -1 })).toBeNull();
  });

  it('на узком экране точка встаёт ниже карточки, а не за ней', () => {
    const f = flat();
    const m = mark(f, 'p2');
    const s = standAt(f, m);
    if (!s) throw new Error('no place');
    const at = (drop: number) => project({ eye: [s.at[0], EYE, s.at[1]], yaw: s.yaw, pitch: lowered(s.pitch, 1.15, 0.8, drop), fov: 1.15 }, 0.8, m.at)[1];
    expect(at(0)).toBeCloseTo(0, 1);
    expect(at(0.45)).toBeCloseTo(-0.45, 1);
  });

  it('точка за стеной не видна и не нажимается, пока стены не прозрачные', () => {
    const f = flat();
    const eye: V3 = [-2, EYE, 0.5];
    const p2 = mark(f, 'p2');
    expect(seen(f, eye, p2, false)).toBe(false);
    expect(seen(f, eye, p2, true)).toBe(true);
    expect(seen(f, eye, mark(f, 'p1'), false)).toBe(true);
    const to = [p2.at[0] - eye[0], p2.at[2] - eye[2]];
    const c = { eye, yaw: Math.atan2(to[0], -to[1]), pitch: Math.atan2(p2.at[1] - EYE, Math.hypot(...to)), fov: 1.15 };
    expect(pickMark(f, c, 400, 400, 200, 200, false)).toBeNull();
    expect(pickMark(f, c, 400, 400, 200, 200, true)?.id).toBe('p2');
    expect(pickMark(f, c, 400, 400, 200, 200, true, () => false)).toBeNull();
  });

  it('взгляд проходит через проём двери, а рядом упирается в стену', () => {
    const f = flat();
    expect(f.walls[hitWall(f, [-2, 1, 0], [1, 0, 0])?.wall ?? 0].room).toBe(1);
    expect(f.walls[hitWall(f, [-2, 1, 1], [1, 0, 0])?.wall ?? 9].room).toBe(0);
    expect(f.walls[hitWall(f, [-2, 2.5, 0], [1, 0, 0])?.wall ?? 9].room).toBe(0);
  });

  it('нажатие сверху выбирает комнату под пальцем', () => {
    const f = flat();
    const c = orbitCam(fitOrbit(f, 1.4, 0, -1.4));
    f.rooms.forEach((r, i) => {
      const [x, y] = project(c, 1.4, [r.mid[0], 0, r.mid[1]]);
      expect(pickRoom(f, c, 1.4, x, y)).toBe(i);
    });
    expect(pickRoom(f, c, 1.4, 0.99, 0.99)).toBe(-1);
    expect(f.walls.filter(w => facesEye(w, c.eye)).length).toBeGreaterThan(0);
  });
});

describe('поверхности для рисования', () => {
  const area = (t: [V2, V2, V2][]) => t.reduce((s, [a, b, c]) => s + Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2, 0);
  const paints = (m: Piece[], layer: Layer) => new Set(m.filter(p => p.layer === layer).map(p => p.paint));

  it('пол Г-образной комнаты покрыт целиком и не выходит за стены', () => {
    const at: V2[] = [[0, 0], [6, 0], [6, 1], [1, 1], [1, 5], [0, 5]];
    expect(area(triangles(at))).toBeCloseTo(10);
    expect(area(triangles([...at].reverse()))).toBeCloseTo(10);
    expect(triangles(at)).toHaveLength(4);
  });

  it('стены рисуются с проёмами: площадь без дверей и окон', () => {
    const f = flat();
    let s = 0;
    meshOf(f, () => 'socket', () => 0).filter(p => p.layer === 'wall' && p.paint !== 'facade').forEach(p => {
      for (let i = 0; i < p.n; i += 3) {
        const [a, b, c] = [0, 1, 2].map(k => [...p.data.slice((i + k) * STRIDE, (i + k) * STRIDE + 3)]);
        const [u, v] = [b.map((x, k) => x - a[k]), c.map((x, k) => x - a[k])];
        s += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
      }
    });
    const full = f.walls.reduce((q, w) => q + w.len * f.h - w.holes.reduce((t, g) => t + (g.x1 - g.x0) * (g.y1 - g.y0), 0), 0);
    expect(Math.abs(s - full) / full).toBeLessThan(0.01);
  });

  it('у каждой группы свой цвет и номер, в ванной плитка, штробы есть только у скрытой проводки', () => {
    const f = flat({ pts: [pt('p1', 300, 400), pt('p2', 700, 100, { line: 'b' }), pt('p4', 700, 400, { k: 'w', line: 'b' }), pt('p5', 800, 400, { k: 'o', line: 'b' }), pt('p6', 850, 400, { k: 'l', line: 'b', h: 2000 })], riser: [120, 380] }, [line('a'), line('b')]);
    const of = (cuts: boolean) => meshOf(f, id => (id === 'a' ? 'socket' : 'light'), id => ['a', 'b'].indexOf(id), cuts);
    const m = of(true);
    expect(paints(m, 'floor').has('tile')).toBe(true);
    expect([...paints(m, 'mark')]).toEqual(expect.arrayContaining(['plate']));
    expect(paints(m, 'wire').has('groove')).toBe(true);
    expect(paints(of(false), 'wire').has('groove')).toBe(false);
    const lines = new Set(m.filter(p => p.layer === 'wire').flatMap(p => Array.from({ length: p.n }, (_x, i) => p.data[i * STRIDE + AT.extra])));
    expect(lines.has(0) && lines.has(1)).toBe(true);
    m.forEach(p => expect(p.data.every(Number.isFinite)).toBe(true));
  });
});
