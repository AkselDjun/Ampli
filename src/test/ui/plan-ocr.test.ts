import { describe, expect, it } from 'vitest';
import { OCR_MAX_SIDE, OCR_MIN_SIDE, evenLight, ocrSide } from '../../ui/planOcr';

describe('photo size for reading labels', () => {
  it('enlarges small screenshots up to twice and shrinks large photos', () => {
    expect(ocrSide(900, 640)).toEqual({ w: 1800, h: 1280 });
    expect(ocrSide(400, 300)).toEqual({ w: 800, h: 600 });
    expect(ocrSide(4000, 3000)).toEqual({ w: OCR_MAX_SIDE, h: 1800 });
    expect(ocrSide(2000, 1500)).toEqual({ w: OCR_MIN_SIDE, h: 1800 });
    expect(ocrSide(0, 100)).toEqual({ w: 0, h: 0 });
  });
});

describe('uneven light on a photo of paper', () => {
  it('makes the paper equally white and keeps the letters dark in the shadow', () => {
    const w = 240;
    const h = 96;
    const px = new Uint8ClampedArray(w * h * 4);
    const paper = (x: number) => 240 - x / 2;
    for (let i = 0; i < w * h; i++) {
      const x = i % w;
      const v = Math.floor(i / w) === 40 ? paper(x) * 0.3 : paper(x);
      px.set([v, v, v, 255], i * 4);
    }
    evenLight(px, w, h);
    const at = (x: number, y: number) => px[(y * w + x) * 4];
    for (const x of [20, 120, 220]) {
      expect(at(x, 60)).toBeGreaterThan(225);
      expect(at(x, 40)).toBeLessThan(95);
    }
  });
});
