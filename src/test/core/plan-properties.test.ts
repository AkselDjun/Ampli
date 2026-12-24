import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import type { Line } from '../../core/types';
import type { SitePlan } from '../../core/planpoints';
import { normPlan } from '../../core/planpoints';
import { isRoute, planRoutes } from '../../core/floorplan';
import { fillPlan } from '../../core/planfill';

const line = (id: string, type: Line['type']): Line => ({ id, name: 'Группа', type, phase: 'L1', zone: 'Кухня', len: '10', lenTyp: true, sockets: '4', apps: [{ id: 'a' + id, name: 'Чайник', w: '1000', n: '1', br: '3' }] });
const lines = [line('a', 'socket'), line('b', 'light')];
const known = (id: unknown): string | undefined => lines.find(l => l.id === id)?.id;
const again = (p: SitePlan) => normPlan(JSON.parse(JSON.stringify(p)), known);

const num = fc.oneof(fc.integer({ min: -50, max: 1100 }), fc.double({ min: -1e9, max: 1e9 }), fc.constantFrom(NaN, null, '12', 'x'));
const list = <T>(x: fc.Arbitrary<T>, maxLength: number) => fc.array(x, { maxLength });
const id = fc.constantFrom('a', 'b', 'нет');
const box = fc.tuple(num, num, num, num).map(([a, b, c, d]) => [a, b, c, b, c, d, a, d]);
const level = fc.record({
  id: fc.constantFrom('l1', 'l2'),
  ratio: num,
  ceil: num,
  cal: fc.oneof(fc.constant([0, 0, 1000, 0, 10000]), list(num, 6)),
  panels: list(fc.record({ board: fc.constantFrom('', 'b', 'нет'), x: num, y: num, h: num }), 3),
  riser: fc.oneof(fc.constant(undefined), fc.tuple(num, num)),
  pts: list(fc.record({ id: fc.constantFrom('p', 'q', 1), k: fc.constantFrom('s', 'w', 'l', 'o', 'z'), line: id, x: num, y: num, h: num, n: num }), 8),
  boxes: list(fc.record({ line: id, x: num, y: num }), 3),
  rooms: list(fc.record({ id: fc.constantFrom('r', 's', 3), name: fc.constantFrom('Кухня', 'Ванная', '', 5), at: fc.oneof(box, list(num, 12)) }), 6),
  gaps: list(fc.record({ id: fc.constantFrom('g', 'h'), k: fc.constantFrom('door', 'win', 'x'), x: num, y: num, w: num, v: fc.constantFrom(true, false, 1) }), 5)
});
const raw = fc.record({ levels: list(level, 6), way: fc.constantFrom('wall', 'floor', 'x', undefined), ways: fc.constantFrom({ a: 'wall' }, { a: 5 }, undefined, []), loops: fc.constantFrom(['a'], undefined, 4) });

describe('план из чужого файла', () => {
  it('приводится к допустимому виду за один раз, а длины и расстановка не дают нечисел и мест за листом', () => {
    fc.assert(fc.property(raw, x => {
      const p = normPlan(x, known);
      if (!p) return;
      expect(again(p)).toEqual(p);
      [...planRoutes(p, lines).values()].filter(isRoute).forEach(r => expect([r.len, r.run.far, ...r.run.br].every(Number.isFinite)).toBe(true));
      const filled = fillPlan(p, 0, lines).plan;
      expect(again(filled)).toEqual(filled);
    }), { numRuns: 400 });
  });
});
