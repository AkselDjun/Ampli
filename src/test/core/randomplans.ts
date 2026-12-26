import * as fc from 'fast-check';
import type { Line } from '../../core/types';
import type { CableWay, PlanGap, PlanLevel, PlanMark, PlanPoint, PlanRoom, SitePlan } from '../../core/planpoints';
import { normPlan } from '../../core/planpoints';
import { edgesOf, gapFrom, spotOn } from '../../core/roomplan';
import { mkLine } from '../../core/templates';

export const lines: Line[] = [
  { ...mkLine('Розетки', 'socket', 10, [['Чайник', 2000, 1]]), id: 'a', lenTyp: true },
  { ...mkLine('Свет', 'light', 10, [['Люстра', 100, 1]]), id: 'b', lenTyp: true },
  { ...mkLine('Варочная панель', 'power', 10, [['Варочная панель', 4500, 1]]), id: 'c', lenTyp: true }
];
export const known = (id: unknown): string | undefined => lines.find(l => l.id === id)?.id;
export const stored = (p: SitePlan): SitePlan => normPlan(JSON.parse(JSON.stringify(p)), known) as SitePlan;

const NAMES = ['Кухня', 'Гостиная', 'Ванная', 'Коридор', 'Спальня', 'Туалет', 'Кабинет', 'Кладовая', 'Детская'];

interface Seed {
  cols: number;
  rows: number;
  shift: number[];
  wall: number;
  metres: number;
  ceil: number;
  way: CableWay;
  loop: boolean;
  spots: [number, number, number, number, number][];
  doors: boolean;
}

export const seed: fc.Arbitrary<Seed> = fc.record({
  cols: fc.integer({ min: 1, max: 3 }),
  rows: fc.integer({ min: 1, max: 3 }),
  shift: fc.array(fc.integer({ min: -45, max: 45 }), { minLength: 32, maxLength: 32 }),
  wall: fc.integer({ min: 6, max: 14 }),
  metres: fc.integer({ min: 8, max: 20 }),
  ceil: fc.integer({ min: 2300, max: 3500 }),
  way: fc.constantFrom<CableWay>('ceil', 'wall', 'floor'),
  loop: fc.boolean(),
  spots: fc.array(fc.tuple(fc.nat(8), fc.nat(3), fc.integer({ min: 5, max: 95 }), fc.integer({ min: 0, max: 60 }), fc.nat(999)), { minLength: 1, maxLength: 14 }),
  doors: fc.boolean()
});

export function planFrom(s: Seed): SitePlan {
  const [w, h] = [900 / s.cols, 900 / s.rows];
  const node = (i: number, j: number): [number, number] => {
    const k = (j * 4 + i) * 2;
    return [50 + i * w + s.shift[k], 50 + j * h + s.shift[k + 1]];
  };
  const rooms: PlanRoom[] = [];
  for (let j = 0; j < s.rows; j++) {
    for (let i = 0; i < s.cols; i++) {
      const q = [node(i, j), node(i + 1, j), node(i + 1, j + 1), node(i, j + 1)];
      const [cx, cy] = [q.reduce((a, p) => a + p[0], 0) / 4, q.reduce((a, p) => a + p[1], 0) / 4];
      const at = q.flatMap(([x, y]) => [x + Math.sign(cx - x) * s.wall / 2, y + Math.sign(cy - y) * s.wall / 2]).map(v => Math.round(v * 10) / 10);
      rooms.push({ id: 'r' + rooms.length, name: NAMES[rooms.length], at });
    }
  }
  const pts: PlanPoint[] = s.spots.map(([r, e, t, off, x], k) => {
    const room = rooms[r % rooms.length];
    const edge = edgesOf(room.at)[e];
    const [px, py] = spotOn(edge, (edge.len * t) / 100, -(off + 1) / 10);
    const kind = (['s', 'w', 'l', 'o'] as PlanMark[])[x % 4];
    return { id: 'p' + k, k: kind, line: ['a', 'b', 'c'][x % 3], x: px, y: py, ...(x % 5 === 0 ? { h: 100 + (x % 19) * 100 } : {}), ...(x % 7 === 0 ? { n: 2 } : {}) };
  });
  const gaps: PlanGap[] = s.doors ? rooms.map((r, k) => {
    const edge = edgesOf(r.at)[k % 4];
    return gapFrom('g' + k, k % 3 === 2 ? 'win' : 'door', { edge }, edge.len / 2, 40);
  }) : [];
  const first = edgesOf(rooms[0].at)[0];
  const [x, y] = spotOn(first, first.len / 3, -2);
  const level: PlanLevel = { id: 'lv', name: 'Квартира', ratio: 1, cal: [0, 0, 1000, 0, s.metres * 1000], ceil: s.ceil, panels: [{ board: '', x, y }], pts, boxes: [], rooms, ...(gaps.length ? { gaps } : {}) };
  return stored({ levels: [level], ...(s.way === 'ceil' ? {} : { way: s.way }), ...(s.loop ? { loops: ['a'] } : {}) });
}
