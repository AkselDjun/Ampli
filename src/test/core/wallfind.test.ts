import { describe, expect, it } from 'vitest';
import { findGap, findRect, inkOf, skewOf, thickOf } from '../../core/wallfind';
import { PAD, ROOMS, paint } from '../planpaint';

const look = (style: 'solid' | 'hollow', s: number) => {
  const { gray, w, h } = paint(style, s);
  const raw = inkOf(gray, w, h);
  return { raw, thick: thickOf(raw, 6 * s) };
};

describe('поиск стен на снимке', () => {
  for (const [style, s] of [['solid', 1], ['hollow', 1], ['solid', 0.6]] as const) {
    it(`обычные комнаты находятся по нажатию внутрь: ${style}, масштаб ${s}`, () => {
      const { raw, thick } = look(style, s);
      for (const [name, r] of Object.entries(ROOMS)) {
        const [x, y] = r.at.map(v => (v + PAD) * s);
        const got = findRect(thick, x, y, 65 * s) ?? findRect(raw, x, y, 65 * s);
        expect(got, name).not.toBeNull();
        got?.forEach((v, i) => expect(Math.abs(v / s - PAD - r.box[i]), name + ' ' + i).toBeLessThanOrEqual(5));
      }
    });
  }

  it('за пределами плана и на пустом листе ничего не находит', () => {
    const { thick } = look('solid', 1);
    expect(findRect(thick, 20, 20, 65)).toBeNull();
    expect(findRect(thick, -5, 20, 65)).toBeNull();
    const blank = inkOf(new Uint8Array(200 * 100).fill(240), 200, 100);
    expect(findRect(blank, 100, 50, 20)).toBeNull();
    expect(skewOf(blank)).toBe(0);
  });

  it('ровный план не считается наклонённым, наклонённый называет угол', () => {
    const { gray, w, h } = paint('solid', 0.7);
    expect(skewOf(inkOf(gray, w, h))).toBe(0);
    const a = (3 * Math.PI) / 180;
    const turned = new Uint8Array(w * h).fill(250);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const [dx, dy] = [x - w / 2, y - h / 2];
        const sx = Math.round(dx * Math.cos(a) + dy * Math.sin(a) + w / 2);
        const sy = Math.round(-dx * Math.sin(a) + dy * Math.cos(a) + h / 2);
        if (sx >= 0 && sy >= 0 && sx < w && sy < h) turned[y * w + x] = gray[sy * w + sx];
      }
    }
    expect(Math.abs(skewOf(inkOf(turned, w, h)) - 3)).toBeLessThanOrEqual(0.5);
  });

  it('ширина двери берётся по разрыву стены, сплошная стена разрыва не даёт', () => {
    const { thick } = look('solid', 1);
    const got = findGap(thick, false, 394 + PAD, 580 + PAD, 436 + PAD, 724 + PAD, 5);
    expect(got?.map(v => v - PAD)).toEqual([540, 620]);
    expect(findGap(thick, false, 394 + PAD, 480 + PAD, 436 + PAD, 724 + PAD, 5)).toBeNull();
    const win = findGap(thick, false, 15 + PAD, 580 + PAD, 436 + PAD, 724 + PAD, -8);
    expect(win && win[1] - win[0]).toBeGreaterThan(125);
  });
});
