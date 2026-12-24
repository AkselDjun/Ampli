import { describe, expect, it } from 'vitest';
import { inkOf, roomIn, wallInks } from '../../core/wallfind';
import { bridged, roomShape, tidy } from '../../core/wallshape';
import { boxOf, insideRoom, roomArea } from '../../core/roomplan';
import { isSquare } from '../../core/planpoints';
import { PAD, ROOMS, SLANT_ROOMS, paint, paintSlanted, spun } from '../planpaint';

const MM = 10;
const PIXEL_WORK_MS = 30_000;

type Sheet = { gray: Uint8Array; w: number; h: number };

const inksOf = ({ gray, w, h }: Sheet) => wallInks(gray, inkOf(gray, w, h), MM);

const finder = (inks: ReturnType<typeof inksOf>) => {
  const shut = bridged(inks.walls, MM);
  return (x: number, y: number) => roomShape(inks, shut, x, y, MM);
};

const search = (sheet: Sheet) => finder(inksOf(sheet));

const flat = spun(0);
const moved = (at: number[]) => at.flatMap((_v, k) => (k % 2 ? [] : flat(at[k], at[k + 1])));

const cornersNear = (got: number[], want: number[], tol: number) => {
  for (let i = 0; i < want.length; i += 2) {
    let d = Infinity;
    for (let k = 0; k < got.length; k += 2) d = Math.min(d, Math.hypot(got[k] - want[i], got[k + 1] - want[i + 1]));
    expect(d, `угол ${want[i]},${want[i + 1]} в ${got.map(v => Math.round(v))}`).toBeLessThanOrEqual(tol);
  }
};

describe('поиск комнат с косыми стенами', { timeout: PIXEL_WORK_MS }, () => {
  for (const deg of [0, 12, 30, 45, 71]) {
    it(`все помещения находятся, когда план повёрнут на ${deg}°`, () => {
      const find = search(paintSlanted(deg));
      const turn = spun(deg);
      for (const [name, r] of Object.entries(SLANT_ROOMS)) {
        const got = find(...turn(...r.at));
        expect(got, name).not.toBeNull();
        if (!got) continue;
        const want = r.shape.flatMap((_v, k) => (k % 2 ? [] : turn(r.shape[k], r.shape[k + 1])));
        expect(got.length, name).toBe(want.length);
        cornersNear(got, want, 6);
        expect(Math.abs(roomArea(got, MM) / roomArea(want, MM) - 1), name).toBeLessThan(0.03);
      }
    });
  }

  it('прямые комнаты остаются прямоугольниками с ровными углами', () => {
    const find = search(paintSlanted(0));
    for (const name of ['left', 'below']) expect(isSquare(find(...flat(...SLANT_ROOMS[name].at)) ?? []), name).toBe(true);
  });

  it('открытая дверь не становится углом комнаты', () => {
    const find = search(paintSlanted(0, [[406, 150, 470, 210, 3], [700, 350, 700, 270, 4]]));
    const got = find(...flat(...SLANT_ROOMS.corner.at));
    expect(got).toHaveLength(SLANT_ROOMS.corner.shape.length);
    cornersNear(got ?? [], moved(SLANT_ROOMS.corner.shape), 6);
  });

  it('угловая комната находится целиком, а не наибольшим прямоугольником', () => {
    const find = search(paintSlanted(0, [[12, 450, 200, 450, 6], [200, 450, 200, 688, 6]]));
    const got = find(...flat(...SLANT_ROOMS.left.at)) ?? [];
    expect(isSquare(got)).toBe(true);
    expect(got).toHaveLength(12);
    cornersNear(got, moved([12, 12, 394, 12, 394, 688, 206, 688, 206, 444, 12, 444]), 6);
  });

  it('снаружи квартиры и на пустом листе ничего не находит', () => {
    const find = search(paintSlanted(30));
    expect(find(60, 60)).toBeNull();
    const [w, h] = [300, 300];
    expect(search({ gray: new Uint8Array(w * h).fill(250), w, h })(150, 150)).toBeNull();
  });

  for (const style of ['solid', 'hollow'] as const) {
    it(`на обычном плане отвечает то же, что поиск прямоугольников: ${style}`, () => {
      const inks = inksOf(paint(style));
      const find = finder(inks);
      for (const [name, r] of Object.entries(ROOMS)) {
        const [x, y] = r.at.map(v => v + PAD);
        const got = find(x, y) ?? [];
        expect(insideRoom(got, x, y), name).toBe(true);
        expect(boxOf(got), name).toEqual(roomIn(inks, x, y));
      }
    });
  }
});

describe('мелкие уступы контура', () => {
  it('срезанный на пару сантиметров угол становится углом', () => {
    expect(tidy([100, 100, 497, 100, 500, 104, 500, 400, 100, 400], MM)).toEqual([100, 100, 500, 100, 500, 400, 100, 400]);
  });

  it('ступенька меньше 12 см ложится на линию длинной стены, а выступ 20 см остаётся', () => {
    expect(tidy([100, 100, 400, 100, 400, 108, 500, 108, 500, 400, 100, 400], MM)).toEqual([100, 100, 500, 100, 500, 400, 100, 400]);
    const ledge = [100, 100, 400, 100, 400, 120, 500, 120, 500, 400, 100, 400];
    expect(tidy(ledge, MM)).toEqual(ledge);
  });

  it('ступенька на косой стене убирается, а сама стена не поворачивается', () => {
    const got = tidy([0, 0, 300, 0, 200, 100, 206, 106, 106, 206, 0, 206], MM);
    expect(got).toHaveLength(8);
    expect((got[5] - got[3]) / (got[4] - got[2])).toBeCloseTo(-1, 5);
  });

  it('треугольник и контур без уступов не меняются', () => {
    expect(tidy([0, 0, 8, 0, 0, 300], MM)).toEqual([0, 0, 8, 0, 0, 300]);
  });
});
