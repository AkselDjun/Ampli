import { describe, expect, it } from 'vitest';
import { tagSpot } from '../../core/plantags';

const room = { l: 0, t: 0, r: 200, b: 160 };
const size = { w: 70, h: 32 };

describe('подпись комнаты на плане', () => {
  it('стоит у верхней стены, когда там нет дверей', () => {
    expect(tagSpot(room, size, [[0, 80], [100, 160]])).toEqual([100, 0]);
  });

  it('уходит от двери в верхней стене', () => {
    const [x, y] = tagSpot(room, size, [[100, 0]]);
    expect(x + size.w / 2 <= 89 || x - size.w / 2 >= 111 || y >= 14).toBe(true);
    expect(x - size.w / 2).toBeGreaterThanOrEqual(room.l);
    expect(y + size.h).toBeLessThanOrEqual(room.b);
  });

  it('в узком коридоре выбирает место с наименьшим числом значков', () => {
    const hall = { l: 0, t: 0, r: 300, b: 40 };
    const [x] = tagSpot(hall, size, [[140, 0], [160, 40]]);
    expect(x).not.toBe(150);
  });

  it('остаётся на месте, если лучшего нет', () => {
    const tiny = { l: 0, t: 0, r: 30, b: 20 };
    expect(tagSpot(tiny, size, [[15, 0]])).toEqual([15, 0]);
  });
});
