import { describe, expect, it } from 'vitest';
import { FLAT, HOUSE_LOW, HOUSE_TOP, TWO_ROOMS, levelOf } from '../../core/exampleplan';
import { flatOf } from '../../core/flat3d';
import type { P2 } from '../../core/flatwalls';
import { ringArea, within } from '../../core/flatwalls';
import { ringTris } from '../../core/flatmesh';

const plans = { квартира: FLAT, 'первый этаж дома': HOUSE_LOW, 'второй этаж дома': HOUSE_TOP, двушка: TWO_ROOMS };

describe('walls of the examples in 3D', () => {
  it.each(Object.entries(plans))('%s has no holes in the walls', (_name, plan) => {
    const flat = flatOf({ levels: [levelOf(plan)] }, 0, []);
    if (!flat) throw new Error('no 3d');
    const rings = flat.shell.blocks.flatMap(b => b.rings);
    const missed = flat.rooms.flatMap(room => room.at.flatMap((a, i) => {
      const b = room.at[(i + 1) % room.at.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const out = ringArea(room.at as P2[]) > 0 ? 1 : -1;
      return Array.from({ length: Math.floor(len / 0.05) }, (_v, k) => {
        const at = (k + 0.5) * 0.05;
        const x = a[0] + ((b[0] - a[0]) * at + (b[1] - a[1]) * 0.04 * out) / len;
        const y = a[1] + ((b[1] - a[1]) * at - (b[0] - a[0]) * 0.04 * out) / len;
        return [x, y];
      }).filter(([x, y]) => !flat.rooms.some(r => within(r.at as P2[], x, y)) && !rings.some(r => within(r.at, x, y) && !r.holes.some(h => within(h, x, y))))
        .map(([x, y]) => room.name + ' ' + x.toFixed(2) + ' ' + y.toFixed(2));
    }));
    expect(missed).toEqual([]);
    rings.forEach(r => {
      const area = ringArea(r.at) + r.holes.reduce((s, h) => s + ringArea(h), 0);
      expect(ringTris(r).reduce((s, t) => s + Math.abs(ringArea(t)), 0)).toBeCloseTo(area, 3);
    });
  });
});
