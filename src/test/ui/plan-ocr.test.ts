import { describe, expect, it } from 'vitest';
import { OCR_MAX_SIDE, OCR_MIN_SIDE, ocrSide } from '../../ui/planOcr';

describe('photo size for reading labels', () => {
  it('enlarges small screenshots up to twice and shrinks large photos', () => {
    expect(ocrSide(900, 640)).toEqual({ w: OCR_MIN_SIDE, h: 1138 });
    expect(ocrSide(400, 300)).toEqual({ w: 800, h: 600 });
    expect(ocrSide(4000, 3000)).toEqual({ w: OCR_MAX_SIDE, h: 1800 });
    expect(ocrSide(2000, 1500)).toEqual({ w: 2000, h: 1500 });
    expect(ocrSide(0, 100)).toEqual({ w: 0, h: 0 });
  });
});
