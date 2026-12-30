import { describe, expect, it } from 'vitest';
import type { Block, P2, Shell, Side } from '../../core/flatwalls';
import { ringArea, shellOf, within } from '../../core/flatwalls';
import * as fc from 'fast-check';

const box = (l: number, t: number, r: number, b: number): P2[] => [[l, t], [r, t], [r, b], [l, b]];
const even = (rooms: P2[][], thick = 0.4, low: number[] = []) => rooms.map((r, i) => r.map(() => ({ thick, low: low.includes(i) })));
const capArea = (s: Shell): number => s.blocks.flatMap(b => b.rings).reduce((sum, r) => sum + ringArea(r.at) + r.holes.reduce((h, q) => h + ringArea(q), 0), 0);
const skinLen = (s: Shell): number => s.skins.filter(q => !q.step).reduce((n, q) => n + Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]), 0);

describe('стены одним телом', () => {
  it('одна комната: рамка заданной толщины с чистыми углами', () => {
    const s = shellOf([box(0, 0, 4, 3)], even([box(0, 0, 4, 3)]));
    expect(capArea(s)).toBeCloseTo(4.8 * 3.8 - 12, 4);
    expect(skinLen(s)).toBeCloseTo(2 * (4.8 + 3.8), 3);
    expect(s.skins).toHaveLength(4);
    s.skins.forEach(q => expect((q.a[0] - 2) * q.n[0] + (q.a[1] - 1.5) * q.n[1]).toBeGreaterThan(0));
  });

  it('две комнаты: перегородка по расстоянию между ними, наружная по своей толщине', () => {
    const rooms = [box(0, 0, 4, 3), box(4.1, 0, 7, 3)];
    const s = shellOf(rooms, even(rooms));
    expect(capArea(s)).toBeCloseTo(7.8 * 3.8 - 12 - 8.7, 3);
    expect(skinLen(s)).toBeCloseTo(2 * (7.8 + 3.8), 3);
  });

  it('угол внутрь и косая стена не дают щелей', () => {
    const at: P2[] = [[0, 0], [5, 0], [5, 2], [3, 2], [3, 4], [0, 4]];
    const s = shellOf([at], even([at], 0.5));
    expect(capArea(s)).toBeCloseTo(6 * 3 + 4 * 2 - 16, 3);
    const slant: P2[] = [[0, 0], [5, 0], [3, 4], [0, 4]];
    const q = shellOf([slant], even([slant], 0.3));
    const p = Math.hypot(2, 4);
    expect(skinLen(q)).toBeGreaterThan(5 + 3 + 4 + p);
    expect(q.skins).toHaveLength(4);
  });

  it('пустота между комнатами заполняется, а не светится насквозь', () => {
    const rooms = [box(0, 0, 3, 3), box(3.1, 0, 6, 1), box(3.1, 1.9, 6, 3), box(5.2, 1.1, 6, 1.8)];
    const s = shellOf(rooms, even(rooms, 0.1));
    const free = 6.2 * 3.2 - rooms.reduce((n, r) => n + ringArea(r), 0);
    expect(capArea(s)).toBeCloseTo(free, 2);
    expect(s.skins.every(q => Math.min(q.a[0], q.b[0]) < 0 || Math.max(q.a[0], q.b[0]) > 6 || Math.min(q.a[1], q.b[1]) < 0 || Math.max(q.a[1], q.b[1]) > 3)).toBe(true);
  });

  it('у балкона низкое ограждение, у дома рядом с ним полная стена', () => {
    const rooms = [box(0, 0, 4, 3), box(0.5, 3.4, 3.5, 4.4)];
    const sides = even(rooms, 0.4);
    sides[1] = [{ thick: 0.4, low: false }, { thick: 0.1, low: true }, { thick: 0.1, low: true }, { thick: 0.1, low: true }];
    const s = shellOf(rooms, sides);
    expect(s.blocks.some(b => b.low && b.out)).toBe(true);
    expect(s.skins.some(q => q.low)).toBe(true);
    expect(s.skins.some(q => q.step)).toBe(true);
    s.blocks.filter(b => b.low).flatMap(b => b.rings).forEach(r => r.at.forEach(p => expect(p[1]).toBeGreaterThanOrEqual(3.39)));
  });

  it('вырез проёма убирает верх стены над собой', () => {
    const rooms = [box(0, 0, 4, 3)];
    const s = shellOf(rooms, even(rooms), [box(1, -0.4, 2, 0)]);
    expect(capArea(s)).toBeCloseTo(4.8 * 3.8 - 12 - 0.4, 3);
  });

  it('на случайных раскладках верх стен не заходит на пол и не накладывается', () => {
    const cell = fc.record({ w: fc.integer({ min: 12, max: 50 }), h: fc.integer({ min: 12, max: 50 }), gap: fc.integer({ min: 0, max: 5 }) });
    fc.assert(fc.property(fc.array(cell, { minLength: 1, maxLength: 5 }), fc.integer({ min: 1, max: 6 }), (cells, t) => {
      let x = 0;
      const rooms = cells.map(c => {
        const r = box(x, 0, x + c.w / 10, c.h / 10);
        x += c.w / 10 + c.gap / 10;
        return r;
      });
      const s = shellOf(rooms, even(rooms, t / 10));
      const rings = s.blocks.flatMap(b => b.rings);
      for (let i = 0; i < 60; i++) {
        const px = -0.7 + ((x + 1.4) * ((i * 37) % 61)) / 61 + 0.0031;
        const py = -0.7 + 6.4 * (((i * 23) % 59) / 59) + 0.0017;
        const n = rings.filter(r => within(r.at, px, py) && !r.holes.some(h => within(h, px, py))).length;
        if (n > (rooms.some(r => within(r, px, py)) ? 0 : 1)) return false;
      }
      return true;
    }), { numRuns: 60 });
  });
});

describe('a balcony exactly as wide as the room behind it', () => {
  const holed = (b: Block, x: number, y: number): boolean => b.rings.some(r => within(r.at, x, y) && !r.holes.some(h => within(h, x, y)));

  it.each([0, 0.00003, 0.00006, 0.0004])('fills the wall between them when the edges differ by %f m', off => {
    const kitchen: P2[] = [[1.52, -3.66995], [4.92003, -3.66995], [4.92003, 0.23], [1.52, 0.23]];
    const balcony: P2[] = [[1.52, -5.27], [4.92003, -5.27], [4.92003, -4.06995 - off], [1.52, -4.06995 - off]];
    const thick = (v: number, low = false, ext = false): Side => ({ thick: v, low, ext });
    const { blocks } = shellOf([kitchen, balcony], [[thick(0.4), thick(0.4, false, true), thick(0.4), thick(0.4)], [thick(0.1, true, true), thick(0.1, true, true), thick(0.4), thick(0.1, true, true)]]);
    const missed: string[] = [];
    for (let x = 1.55; x < 4.9; x += 0.05) for (let y = -4.06; y < -3.68; y += 0.02) if (!blocks.some(b => holed(b, x, y))) missed.push(x.toFixed(2) + ' ' + y.toFixed(2));
    expect(missed).toEqual([]);
    const corners = blocks.filter(b => b.owner === 0).flatMap(b => b.rings.flatMap(r => r.at));
    expect(corners.length).toBeGreaterThanOrEqual(4);
  });
});

describe('two rooms sharing an outer wall', () => {
  const box = (l: number, t: number, r: number, b: number): P2[] => [[l, t], [r, t], [r, b], [l, b]];
  const side = (ext: boolean): Side => ({ thick: 0.4, low: false, ext });
  const inside = (b: Block, x: number, y: number): boolean => b.rings.some(r => within(r.at, x, y) && !r.holes.some(h => within(h, x, y)));

  it.each([0, 0.0001, 0.0002, 0.0003, 0.0007])('covers the whole wall when the partition is off by %f m', off => {
    const [bath, hall] = [box(-1.05, 2.16, 0.75 - off, 4.06), box(0.87, 2.16, 4.57, 4.06)];
    const { blocks } = shellOf([bath, hall], [[side(true), side(false), side(true), side(true)], [side(true), side(true), side(true), side(false)]]);
    const missed: string[] = [];
    for (let x = -1.43; x < 4.95; x += 0.031) for (let y = 1.78; y < 4.45; y += 0.029) {
      if (!within(bath, x, y) && !within(hall, x, y) && !blocks.some(b => inside(b, x, y))) missed.push(x.toFixed(2) + ' ' + y.toFixed(2));
    }
    expect(missed).toEqual([]);
  });
});
