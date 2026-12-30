import { describe, expect, it } from 'vitest';
import type { Picture, TextNets } from '../../core/panelsight';
import { blobsOf, lineOf, shrunk, textOf, wordsOf } from '../../core/panelsight';
import { PANEL_SIGNS } from '../../core/panelsigns';

const paint = (w: number, h: number, on: (x: number, y: number) => boolean): Float32Array => Float32Array.from({ length: w * h }, (_, i) => (on(i % w, Math.floor(i / w)) ? 0.9 : 0));
const picture = (w: number, h: number, on: (x: number, y: number) => boolean): Picture => {
  const px = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) px.set([0, 0, 0, 255], (y * w + x) * 4);
  return { w, h, px };
};
const reading = (best: number[], signs = 4) => {
  const data = new Float32Array(best.length * signs);
  best.forEach((b, i) => { data[i * signs + b] = 0.8; });
  return { data, steps: best.length, signs };
};

describe('области с надписями', () => {
  it('прямая надпись даёт середину и размер с запасом', () => {
    const [b, ...rest] = blobsOf(paint(100, 60, (x, y) => x >= 20 && x < 60 && y >= 20 && y < 30), 100, 60);
    expect(rest).toHaveLength(0);
    expect(b.x).toBeCloseTo(40, 0);
    expect(b.y).toBeCloseTo(25, 0);
    expect(b.w).toBeGreaterThan(40);
    expect(b.h).toBeGreaterThan(10);
    expect(b.a).toBeCloseTo(0, 2);
  });

  it('наклонная надпись сохраняет наклон', () => {
    const a = 0.2;
    const [b] = blobsOf(paint(200, 100, (x, y) => Math.abs((x - 100) * Math.cos(a) + (y - 50) * Math.sin(a)) < 50 && Math.abs((y - 50) * Math.cos(a) - (x - 100) * Math.sin(a)) < 6), 200, 100);
    expect(b.a).toBeCloseTo(a, 1);
  });

  it('мелкие пятна и слабый отклик пропускаются', () => {
    expect(blobsOf(paint(50, 50, (x, y) => x < 3 && y < 3), 50, 50)).toEqual([]);
    expect(blobsOf(new Float32Array(2500).fill(0.35), 50, 50)).toEqual([]);
  });
});

describe('строка и текст', () => {
  it('строка приводится к высоте 48 и сохраняет пропорции', () => {
    const { x, w } = lineOf(picture(200, 100, () => false), { x: 100, y: 50, w: 90, h: 30, a: 0 });
    expect(w).toBe(144);
    expect(x).toHaveLength(3 * 48 * 144);
    expect(x.every(v => Math.abs(v - 1) < 0.01)).toBe(true);
  });

  it('повторы склеиваются, пропуск разделяет одинаковые знаки', () => {
    const { t, p } = textOf(reading([1, 1, 0, 1, 2, 2]), ['a', 'b', 'c']);
    expect(t).toBe('aab');
    expect(p).toBeCloseTo(0.8, 5);
    expect(textOf(reading([0, 0]), ['a'])).toEqual({ t: '', p: 0 });
  });

  it('набор знаков совпадает с размером сети: пропуск, знаки и пробел', () => {
    expect(PANEL_SIGNS).toHaveLength(436);
    expect(PANEL_SIGNS.slice(0, 13).join('')).toBe('0123456789ABC');
  });
});

describe('снимок целиком', () => {
  it('уменьшение усредняет, а не выбрасывает точки', () => {
    const s = shrunk(picture(4, 4, x => x % 2 === 0), 0.5);
    expect([s.w, s.h]).toEqual([2, 2]);
    expect(s.px[0]).toBeCloseTo(128, -1);
  });

  it('надпись на стыке частей находится один раз и на своём месте', async () => {
    const inked = (x: number, y: number) => x >= 880 && x < 940 && y >= 300 && y < 324;
    let parts = 0;
    const nets: TextNets = {
      find: (x, w, h) => {
        parts++;
        return Promise.resolve(Float32Array.from({ length: w * h }, (_, i) => (x[i] < -1 ? 0.9 : 0)));
      },
      read: () => Promise.resolve(reading([1, 2]))
    };
    const shares: number[] = [];
    const got = await wordsOf(nets, picture(1700, 700, inked), ['C', '1'], s => shares.push(s));
    expect(parts).toBeGreaterThan(1);
    expect(got.words).toHaveLength(1);
    expect(got.words[0].t).toBe('C1');
    expect(Math.abs(got.words[0].x - 910)).toBeLessThan(3);
    expect(Math.abs(got.words[0].y - 312)).toBeLessThan(3);
    expect(shares[shares.length - 1]).toBeCloseTo(1, 5);
    expect([...shares].sort((a, b) => a - b)).toEqual(shares);
  });

  it('неуверенный текст отбрасывается', async () => {
    const low = reading([1]);
    low.data[1] = 0.3;
    const nets: TextNets = { find: (x, w, h) => Promise.resolve(Float32Array.from({ length: w * h }, (_, i) => (x[i] < -1 ? 0.9 : 0))), read: () => Promise.resolve(low) };
    expect((await wordsOf(nets, picture(1700, 700, (x, y) => x > 100 && x < 200 && y > 100 && y < 130), ['C'])).words).toEqual([]);
  });
});
