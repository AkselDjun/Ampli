import { describe, expect, it } from 'vitest';
import { tableOf } from '../../core/plansheet';
import { roomArea } from '../../core/roomplan';
import { inkOf, wallInks } from '../../core/wallfind';
import { bridged, parted, roomShape } from '../../core/wallshape';

const MM = 12;
const [W, H] = [900, 700];

type Box = (l: number, t: number, r: number, b: number, v?: number) => void;

const sheet = (draw: (box: Box) => void, back = 250) => {
  const gray = new Uint8Array(W * H).fill(back);
  draw((l, t, r, b, v = 30) => {
    for (let y = t; y < b; y++) gray.fill(v, y * W + l, y * W + r);
  });
  return gray;
};

const search = (gray: Uint8Array) => {
  const inks = wallInks(gray, inkOf(gray, W, H), MM);
  const shut = bridged(inks.walls, MM);
  return (x: number, y: number) => roomShape(inks, shut, x, y, MM);
};

const area = (at: number[] | null) => (at ? roomArea(at, MM) : 0);

const frame = (box: Box, l: number, t: number, r: number, b: number) => {
  box(l, t, r, t + 2);
  box(l, b - 2, r, b);
  box(l, t, l + 2, b);
  box(r - 2, t, r, b);
};

const label = (box: Box, x: number, y: number) => {
  for (const d of [-14, 0, 14]) frame(box, x + d - 5, y + 6, x + d + 5, y + 24);
  frame(box, x - 5, y - 26, x + 5, y - 8);
  box(x - 32, y - 1, x + 32, y + 1);
};

const plan = (box: Box) => {
  frame(box, 60, 60, 840, 640);
  frame(box, 100, 100, 400, 400);
  frame(box, 100, 420, 400, 600);
  label(box, 250, 250);
  label(box, 250, 510);
  box(420, 100, 800, 102);
  box(420, 100, 422, 300);
  box(420, 298, 520, 300);
  box(518, 298, 520, 600);
  box(518, 598, 800, 600);
  box(798, 100, 800, 600);
  label(box, 680, 380);
  box(396, 200, 430, 202);
};

describe('поэтажный план: стены двумя тонкими линиями', () => {
  it('комната обводится целиком, а не до черты под номером', () => {
    const at = search(sheet(plan));
    for (const [x, y] of [[250, 250], [250, 220], [250, 290], [200, 250]]) expect(area(at(x, y)), `${x} ${y}`).toBeCloseTo((296 * 296 * MM * MM) / 1e6, 0);
    expect(area(at(250, 510))).toBeCloseTo((296 * 176 * MM * MM) / 1e6, 0);
  });

  it('комната углом обводится по своим стенам', () => {
    const at = search(sheet(plan))(680, 380);
    expect(at).toHaveLength(12);
    expect(area(at)).toBeCloseTo(((376 * 496 - 98 * 300) * MM * MM) / 1e6, 0);
  });

  it('проём без двери делит две комнаты', () => {
    const at = search(sheet(box => {
      frame(box, 60, 60, 840, 640);
      box(100, 100, 800, 102);
      box(100, 100, 102, 600);
      box(798, 100, 800, 600);
      box(100, 598, 800, 600);
      for (const [t, b] of [[100, 300], [370, 600]]) for (const x of [440, 470]) box(x, t, x + 2, b);
      for (const y of [298, 370]) box(440, y, 472, y + 2);
      box(442, 100, 470, 102, 250);
      box(442, 598, 470, 600, 250);
    }));
    expect(area(at(250, 350))).toBeCloseTo((338 * 496 * MM * MM) / 1e6, 0);
    expect(area(at(640, 350))).toBeCloseTo((326 * 496 * MM * MM) / 1e6, 0);
  });

  it('прямой угол без проёма не делится', () => {
    const room = [0, 0, 400, 0, 400, 200, 200, 200, 200, 400, 0, 400];
    expect(parted(room, 100, 100, MM)).toEqual(room);
  });
});

describe('лист на столе', () => {
  const onTable = (paper: number, table: number) => {
    const gray = sheet(plan, paper);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < 30 || y < 34 || x > 868 || y > 664) gray[y * W + x] = table;
    return gray;
  };

  it('стол вокруг листа отделяется, стены остаются', () => {
    for (const [paper, table] of [[220, 60], [240, 150], [130, 50]]) {
      const mask = tableOf(onTable(paper, table), W, H);
      expect(mask, `${paper} ${table}`).not.toBeNull();
      expect(mask?.[10 * W + 450]).toBe(1);
      expect(mask?.[350 * W + 5]).toBe(1);
      for (const [x, y] of [[61, 300], [250, 250], [799, 300], [450, 639]]) expect(mask?.[y * W + x], `${x} ${y}`).toBe(0);
    }
  });

  it('после этого обводится комната, а не весь лист', () => {
    const gray = onTable(220, 60);
    const mask = tableOf(gray, W, H);
    expect(area(search(gray.map((v, i) => (mask?.[i] ? 255 : v)))(250, 250))).toBeCloseTo((296 * 296 * MM * MM) / 1e6, 0);
  });

  it('скан и план, обрезанный по наружным стенам, не меняются', () => {
    expect(tableOf(sheet(plan), W, H)).toBeNull();
    for (const t of [15, 34]) {
      const tight = sheet(box => {
        box(0, 0, W, H);
        box(t, t, W - t, H - t, 250);
        box(400, 0, 408, H);
        box(0, 300, W, 308);
      });
      expect(tableOf(tight, W, H)?.some(v => v === 1) ?? false, String(t)).toBe(false);
    }
  });
});
