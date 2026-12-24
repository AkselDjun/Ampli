import { describe, expect, it } from 'vitest';
import { eraseLines } from '../../ui/floorplan/roomCrop';

const W = 200;
const H = 160;

const blank = () => new Uint8ClampedArray(W * H * 4).fill(255);
const dot = (px: Uint8ClampedArray, x: number, y: number, v = 60) => { if (x >= 0 && y >= 0 && x < W && y < H) px.set([v, v, v, 255], (y * W + x) * 4); };
const dark = (px: Uint8ClampedArray, l: number, t: number, r: number, b: number): number => {
  let n = 0;
  for (let y = t; y < b; y++) for (let x = l; x < r; x++) if (px[(y * W + x) * 4] < 200) n++;
  return n;
};

const letter = (px: Uint8ClampedArray, x: number, y: number) => {
  for (let j = 0; j < 14; j++) for (const i of [0, 1, 8, 9]) dot(px, x + i, y + j);
  for (let i = 0; i < 10; i++) for (const j of [6, 7]) dot(px, x + i, y + j);
};

describe('вырезанная комната перед чтением', () => {
  it('стирает косую стену и створку двери, а буквы оставляет', () => {
    const px = blank();
    for (let k = 0; k < 120; k++) for (const d of [0, 1]) dot(px, 70 + k + d, 150 - k);
    for (let a = 0; a <= 90; a += 0.5) dot(px, Math.round(20 + 40 * Math.cos((a * Math.PI) / 180)), Math.round(110 + 40 * Math.sin((a * Math.PI) / 180)));
    for (let k = 0; k <= 40; k++) dot(px, 20, 110 + k);
    for (const k of [0, 1, 2, 3]) letter(px, 30 + k * 13, 40);
    const text = dark(px, 25, 35, 90, 60);
    eraseLines(px, W, H);
    expect(dark(px, 25, 35, 90, 60)).toBe(text);
    expect(dark(px, 0, 0, W, H)).toBe(text);
  });

  it('крупная слитная подпись в маленькой комнате остаётся', () => {
    const px = blank();
    for (let k = 0; k < 9; k++) {
      letter(px, 20 + k * 12, 60);
      for (const i of [10, 11]) dot(px, 20 + k * 12 + i, 72);
    }
    const text = dark(px, 0, 0, W, H);
    eraseLines(px, W, H);
    expect(dark(px, 0, 0, W, H)).toBe(text);
  });
});
