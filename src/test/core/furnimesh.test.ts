import { describe, expect, it } from 'vitest';
import type { Item3 } from '../../core/flat3d';
import type { ItemKind } from '../../core/planpoints';
import type { Piece } from '../../core/flatpen';
import { AT, Kit, STRIDE } from '../../core/flatpen';
import { furnish3 } from '../../core/furnimesh';
import { WARES } from '../../core/furnish';

const kinds = Object.keys(WARES) as ItemKind[];
const TALLER: Partial<Record<ItemKind, number>> = { basin: 1.1, sink: 0.25, bath: 1.25, desk: 0.5, night: 0.4, coffee: 0.25, table: 0.1, bed: 0.05 };
const PROUD = 0.08;

const build = (k: ItemKind, more: Partial<Item3> = {}): Piece[] => {
  const { w, d, h } = WARES[k];
  const kit = new Kit();
  furnish3(kit, { id: 'i', k, w, d, h, a: 0, at: [0, 0], room: 0, ...more } as Item3);
  return kit.done();
};
const points = (pieces: Piece[], off: number): number[][] => pieces.filter(p => p.layer !== 'shade')
  .flatMap(p => Array.from({ length: p.n }, (_x, i) => [...p.data.slice(i * STRIDE + off, i * STRIDE + off + 3)]));
const reach = (at: number[][], i: number): [number, number] => at.reduce<[number, number]>(([lo, hi], v) => [Math.min(lo, v[i]), Math.max(hi, v[i])], [Infinity, -Infinity]);

describe('формы мебели', () => {
  it.each(kinds)('%s занимает своё место и не выходит за размеры', k => {
    const { w, d, h } = WARES[k];
    for (const s of [1, 1.4, 0.75]) {
      const at = points(build(k, { w: w * s, d: d * s, h: h * s }), AT.pos);
      expect(at.length).toBeGreaterThan(0);
      expect(at.flat().every(Number.isFinite)).toBe(true);
      const [[x0, x1], [y0, y1], [z0, z1]] = [reach(at, 0), reach(at, 1), reach(at, 2)];
      expect(Math.max(-x0, x1)).toBeLessThan((w * s) / 2 + PROUD);
      expect(Math.max(-z0, z1)).toBeLessThan((d * s) / 2 + PROUD);
      expect(x1 - x0).toBeGreaterThan(w * s * 0.85);
      expect(z1 - z0).toBeGreaterThan(d * s * 0.85);
      expect(y0).toBeGreaterThan(-0.001);
      expect(y1).toBeLessThan(h * s + (TALLER[k] ?? 0.03));
    }
  });

  it.each(kinds)('%s освещается ровно: нормали единичной длины', k => {
    points(build(k), AT.normal).forEach(n => expect(Math.abs(Math.hypot(...n) - 1)).toBeLessThan(0.06));
  });

  it('повёрнутый предмет меняет ширину и глубину местами', () => {
    const at = points(build('wardrobe', { a: Math.PI / 2, at: [3, 2] }), AT.pos);
    const [[x0, x1], [z0, z1]] = [reach(at, 0), reach(at, 2)];
    expect(x1 - x0).toBeCloseTo(WARES.wardrobe.d, 1);
    expect(z1 - z0).toBeCloseTo(WARES.wardrobe.w, 1);
    expect((z0 + z1) / 2).toBeCloseTo(2, 1);
  });

  it('под предметом лежит тень, у радиатора на стене её нет', () => {
    const shade = (k: ItemKind) => build(k).some(p => p.layer === 'shade');
    expect(shade('sofa')).toBe(true);
    expect(shade('rug')).toBe(true);
    expect(shade('rad')).toBe(false);
  });
});
