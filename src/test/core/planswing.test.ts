import { describe, expect, it } from 'vitest';
import type { Hole } from '../../core/planfind';
import type { Shade } from '../../core/planswing';
import { leafOf } from '../../core/planswing';

const S = 200;
const LEN = 50;
const hole: Hole = { k: 'door', x: 100, y: 100, ux: 1, uy: 0, len: LEN, thick: 8, sure: 0.9 };

function sheet(draw: (dot: (x: number, y: number) => void) => void): Shade {
  const px = new Uint8Array(S * S).fill(250);
  draw((x, y) => {
    for (const [i, j] of [[0, 0], [1, 0], [0, 1]]) px[(Math.round(y) + j) * S + Math.round(x) + i] = 40;
  });
  return { w: S, h: S, px };
}

const door = (hinge: 0 | 1, side: 0 | 1, turn = 90, arc = true): Shade => sheet(dot => {
  const x = 100 + (hinge ? LEN / 2 : -LEN / 2);
  const [k, down] = [hinge ? -1 : 1, side ? -1 : 1];
  const rad = (turn * Math.PI) / 180;
  for (let t = 0; t <= LEN; t += 0.3) dot(x + k * Math.cos(rad) * t, 100 + down * Math.sin(rad) * t);
  if (arc) for (let a = 0; a <= rad; a += 0.004) dot(x + k * Math.cos(a) * LEN, 100 + down * Math.sin(a) * LEN);
});

describe('куда открывается дверь на снимке', () => {
  it('узнаёт петли и сторону по полотну с дугой', () => {
    expect(([[0, 0], [1, 0], [0, 1], [1, 1]] as const).map(([h, s]) => leafOf(door(h, s), hole))).toEqual([1, 2, 3, 4]);
  });

  it('полотно без дуги узнаёт, только если оно приоткрыто: отвесная линия может быть стеной', () => {
    expect(leafOf(door(0, 1, 40, false), hole)).toBe(3);
    expect(leafOf(door(0, 1, 90, false), hole)).toBeUndefined();
  });

  it('без рисунка двери, у окна и у слишком мелкого проёма ничего не придумывает', () => {
    expect(leafOf(sheet(() => undefined), hole)).toBeUndefined();
    expect(leafOf(door(0, 0), { ...hole, k: 'win' })).toBeUndefined();
    expect(leafOf(door(0, 0), { ...hole, len: 10 })).toBeUndefined();
  });
});
