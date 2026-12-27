import { describe, expect, it } from 'vitest';
import type { Warp } from '../../core/planlean';
import { leanOf, mixed, spotAt, undone } from '../../core/planlean';
import type { Stroke } from '../../core/wallshape';

const W = 1000;
const H = 800;
const PLAN: Stroke[] = [
  [100, 100, 900, 100], [100, 700, 900, 700], [100, 100, 100, 700], [900, 100, 900, 700],
  [500, 100, 500, 420], [100, 420, 500, 420], [500, 300, 900, 300], [300, 420, 300, 700], [650, 300, 650, 700]
];

function camera(tiltX: number, tiltY: number, roll: number): Warp {
  const f = 0.78 * W;
  const [a, b, c] = [tiltX, tiltY, roll].map(v => (v * Math.PI) / 180);
  const rx: Warp = [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)];
  const ry: Warp = [Math.cos(b), 0, Math.sin(b), 0, 1, 0, -Math.sin(b), 0, Math.cos(b)];
  const rz: Warp = [Math.cos(c), -Math.sin(c), 0, Math.sin(c), Math.cos(c), 0, 0, 0, 1];
  const into: Warp = [f, 0, W / 2, 0, f, H / 2, 0, 0, 1];
  return mixed(into, mixed(rz, mixed(rx, mixed(ry, undone(into)))));
}

const seen = (m: Warp, list = PLAN): Stroke[] => list.map(([a, b, c, d]) => [...spotAt(m, a, b), ...spotAt(m, c, d)]);

const slant = ([x1, y1, x2, y2]: Stroke): number => {
  const a = Math.abs((Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI) % 90;
  return Math.min(a, 90 - a);
};

describe('выравнивание снимка по стенам', () => {
  it('ровный план почти не двигает', () => {
    expect(leanOf(PLAN, W, H)?.shift).toBeLessThan(0.002);
  });

  it.each([[0, 0, 4], [0, 0, -9], [18, 0, 0], [0, -15, 3], [14, 12, -5]])('возвращает прямые углы и пропорции после наклона %s, %s, %s', (x, y, r) => {
    const shot = seen(camera(x, y, r));
    const got = leanOf(shot, W, H);
    expect(got).not.toBeNull();
    const flat = seen(got?.warp as Warp, shot);
    flat.forEach(s => expect(slant(s)).toBeLessThan(0.3));
    const len = ([x1, y1, x2, y2]: Stroke): number => Math.hypot(x2 - x1, y2 - y1);
    expect(len(flat[0]) / len(flat[2])).toBeCloseTo(800 / 600, 1);
    expect(len(flat[0]) / len(flat[1])).toBeCloseTo(1, 2);
  });

  it('косая стена не сбивает направление', () => {
    const got = leanOf(seen(camera(0, 0, 5), [...PLAN, [650, 420, 860, 640], [640, 430, 850, 650]]), W, H);
    expect(slant(seen(got?.warp as Warp, seen(camera(0, 0, 5)))[0])).toBeLessThan(0.4);
  });

  it('без стен в двух направлениях ничего не предлагает', () => {
    expect(leanOf([[0, 0, 500, 0], [0, 100, 500, 100], [0, 200, 500, 200]], W, H)).toBeNull();
    expect(leanOf([], W, H)).toBeNull();
  });

  it('обратное преобразование возвращает точку на место', () => {
    const m = camera(10, -8, 6);
    const [x, y] = spotAt(undone(m), ...spotAt(m, 123, 456));
    expect(x).toBeCloseTo(123, 6);
    expect(y).toBeCloseTo(456, 6);
  });
});
