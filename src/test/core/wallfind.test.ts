import { describe, expect, it } from 'vitest';
import { findGap, findRect, inkOf, roomIn, skewOf, thickOf, wallInks } from '../../core/wallfind';
import { PAD, ROOMS, paint } from '../planpaint';

const look = (style: 'solid' | 'hollow', s: number) => {
  const { gray, w, h } = paint(style, s);
  const raw = inkOf(gray, w, h);
  return { thick: thickOf(raw, 6 * s) };
};

const MM = 20;

const flat = (draw: (box: (l: number, t: number, r: number, b: number, v: number) => void) => void) => {
  const [w, h] = [360, 280];
  const gray = new Uint8Array(w * h).fill(250);
  draw((l, t, r, b, v) => {
    for (let y = t; y < b; y++) gray.fill(v, y * w + l, y * w + r);
  });
  return wallInks(gray, inkOf(gray, w, h), MM);
};

const near = (got: number[] | null, want: number[]) => {
  expect(got).not.toBeNull();
  got?.forEach((v, i) => expect(Math.abs(v - want[i]), String(got)).toBeLessThanOrEqual(4));
};

const shell = (box: (l: number, t: number, r: number, b: number, v: number) => void, v: number) => {
  box(20, 20, 340, 260, v);
  box(40, 40, 320, 240, 250);
};

describe('поиск стен на планах застройщиков', () => {
  it('толстая наружная стена не мешает найти комнату по обе стороны перегородки', () => {
    const s = flat(box => {
      shell(box, 10);
      box(178, 40, 183, 240, 10);
    });
    near(roomIn(s, 100, 140), [40, 40, 178, 240]);
    near(roomIn(s, 250, 140), [183, 40, 320, 240]);
  });

  it('серая заливка считается стеной, перегородка из двух линий с серым между ними тоже', () => {
    const s = flat(box => {
      shell(box, 180);
      box(176, 40, 184, 240, 40);
      box(178, 40, 182, 240, 212);
    });
    near(roomIn(s, 100, 140), [40, 40, 176, 240]);
    near(roomIn(s, 250, 140), [184, 40, 320, 240]);
  });

  it('окно почти во всю стену не разрывает комнату', () => {
    const s = flat(box => {
      shell(box, 10);
      box(178, 40, 183, 240, 10);
      box(200, 20, 300, 40, 250);
      for (const y of [20, 29, 38]) box(200, y, 300, y + 2, 40);
    });
    near(roomIn(s, 250, 140), [183, 40, 320, 240]);
  });

  it('борт ванны и мебель у стены остаются внутри комнаты', () => {
    const s = flat(box => {
      shell(box, 10);
      box(178, 40, 183, 240, 10);
      box(40, 80, 178, 82, 40);
      box(40, 86, 178, 88, 40);
      box(60, 180, 130, 182, 40);
    });
    near(roomIn(s, 100, 140), [40, 40, 178, 240]);
  });

  it('повторное нажатие на том же снимке даёт то же, что первое на свежем', () => {
    const fresh = () => flat(box => {
      shell(box, 10);
      box(178, 40, 183, 240, 10);
      box(40, 120, 178, 125, 10);
    });
    const same = fresh();
    for (const [x, y] of [[100, 80], [250, 140], [100, 200], [250, 140], [100, 80]]) expect(roomIn(same, x, y)).toEqual(roomIn(fresh(), x, y));
    near(roomIn(same, 100, 80), [40, 40, 178, 120]);
    near(roomIn(same, 100, 200), [40, 125, 178, 240]);
  });
});

describe('поиск стен на снимке', () => {
  for (const [style, s] of [['solid', 1], ['hollow', 1], ['solid', 0.6]] as const) {
    it(`обычные комнаты находятся по нажатию внутрь: ${style}, масштаб ${s}`, () => {
      const { gray, w, h } = paint(style, s);
      const inks = wallInks(gray, inkOf(gray, w, h), 10 / s);
      for (const [name, r] of Object.entries(ROOMS)) {
        const [x, y] = r.at.map(v => (v + PAD) * s);
        const got = roomIn(inks, x, y);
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
    const low = { x: 436 + PAD, y: 394 + PAD, ux: 1, uy: 0, len: 288, nx: 0, ny: 1 };
    const got = findGap(thick, low, 580 - 436, 0, 5);
    expect(got?.map(v => v + 436)).toEqual([540, 620]);
    expect(findGap(thick, low, 480 - 436, 0, 5)).toBeNull();
    const win = findGap(thick, { ...low, y: 15 + PAD, ny: -1 }, 580 - 436, 0, 8);
    expect(win && win[1] - win[0]).toBeGreaterThan(125);
  });
});
