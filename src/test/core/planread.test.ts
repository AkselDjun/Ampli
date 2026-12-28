import { describe, expect, it } from 'vitest';
import type { Found } from '../../core/planfind';
import type { Sizes } from '../../core/plansigns';
import { blankLevel } from '../../core/floorplan';
import { applied, carried, doubtsLeft, planFrom } from '../../core/planread';
import { unitMm } from '../../core/planscale';
import { roomArea } from '../../core/roomplan';

const rect = (l: number, t: number, w: number, h: number): number[] => [l, t, l + w, t, l + w, t + h, l, t + h];
const W = 500;
const H = 400;
const found = (more: Partial<Found> = {}): Found => ({
  rooms: [rect(50, 50, 200, 150), rect(260, 50, 160, 150)],
  open: [false, false],
  holes: [{ k: 'door', x: 255, y: 120, len: 40, ux: 0, uy: 1, sure: 0.9 }, { k: 'win', x: 150, y: 46, len: 70, ux: 1, uy: 0, sure: 0.5 }],
  passes: [],
  mm: 21,
  ...more
} as Found);
const sizes = (more: Partial<Sizes> = {}): Sizes => ({ mm: 20, n: 4, areas: [12, 9.6], sides: [[], []], ...more } as Sizes);
const ids = () => { let n = 0; return () => 'n' + ++n; };
const read = (f = found(), s: Sizes | null = sizes(), names: string[] = []) => planFrom(f, s, names, W, H, ids());

describe('план из найденного на снимке', () => {
  it('ставит комнаты и проёмы в сетку плана, масштаб даёт прочитанные размеры', () => {
    const got = read();
    const lv = applied(blankLevel('a', 'Квартира', 10, 8), { ...got, warp: [1, 0, 0, 0, 1, 0, 0, 0, 1], from: [W, H], size: [W, H] });
    expect(lv.rooms?.map(r => roomArea(r.at, unitMm(lv)))).toEqual([expect.closeTo(12, 1), expect.closeTo(9.6, 1)]);
    expect(lv.rooms?.map(r => r.area)).toEqual([12, 9.6]);
    expect(lv.gaps?.map(g => [g.k, Math.round(g.w * unitMm(lv))])).toEqual(expect.arrayContaining([['door', 800], ['win', 1400]]));
  });

  it('без размеров масштаб не придумывает', () => {
    expect(read(found(), null).cal).toBeUndefined();
  });

  it('отмечает расхождение площади, незакрытую стену и нечёткий проём', () => {
    const got = read(found({ open: [false, true] }), sizes({ areas: [15, 9.6] }));
    const win = got.gaps.find(g => g.k === 'win');
    expect(got.doubts).toEqual({ [got.rooms[0].id]: 'area', [got.rooms[1].id]: 'open', [win?.id ?? '']: 'gap' });
    expect(got.rooms[0].area).toBe(15);
  });

  it('окно шириной с дверь между двумя комнатами считает дверью и просит проверить, окно на лоджию не трогает', () => {
    const inner = { k: 'win', x: 255, y: 120, len: 60, ux: 0, uy: 1, thick: 10, sure: 0.95 };
    const one = read(found({ holes: [inner] as Found['holes'] }));
    expect(one.gaps).toHaveLength(1);
    expect(one.doubts).toEqual({ [one.gaps[0].id]: 'gap' });
    expect(one.gaps[0].k).toBe('door');
    expect(read(found({ holes: [{ ...inner, len: 110 }] as Found['holes'] })).gaps[0].k).toBe('win');
    expect(read(found({ holes: [{ ...inner, sure: 0.5 }] as Found['holes'] })).gaps).toEqual([]);
    const two = read(found({ rooms: [rect(50, 50, 200, 150), rect(260, 50, 60, 150)], holes: [inner] as Found['holes'] }), null);
    expect(two.gaps.map(g => g.k)).toEqual(['win']);
    expect(two.doubts).toEqual({});
  });

  it('дверь открывается так, как нарисована, даже если стена идёт в обратную сторону', () => {
    const door = { k: 'door', x: 255, y: 120, len: 40, ux: 0, uy: 1, thick: 10, sure: 0.9, leaf: 1 };
    const [way, back] = [door, { ...door, uy: -1, leaf: 4 }].map(q => read(found({ holes: [q] as Found['holes'] })).gaps[0]);
    expect(way.o).toBe(1);
    expect(back.o).toBe(1);
    expect(read(found({ holes: [{ ...door, leaf: undefined }] as Found['holes'] })).gaps[0].o).toBeUndefined();
  });

  it('проход, где на плане нет стены, становится проёмом без двери и просит проверить', () => {
    const got = read(found({ holes: [], passes: [{ x: 255, y: 120, ux: 0, uy: 1, len: 90 }] }));
    expect(got.gaps).toHaveLength(1);
    expect(got.gaps[0]).toMatchObject({ k: 'door', o: 0 });
    expect(got.doubts).toEqual({ [got.gaps[0].id]: 'pass' });
    expect(read(found({ holes: [], passes: [{ x: 50, y: 120, ux: 0, uy: 1, len: 90 }] })).gaps).toEqual([]);
  });

  it('одинаковые названия нумерует, без названия даёт номер', () => {
    expect(read(found(), sizes(), ['Спальня', 'Спальня']).rooms.map(r => r.name)).toEqual(['Спальня', 'Спальня 2']);
    expect(read().rooms.map(r => r.name)).toEqual(['Помещение 1', 'Помещение 2']);
  });

  it('проём вдали от стен не ставится', () => {
    const got = read(found({ holes: [{ k: 'door', x: 150, y: 330, len: 40, ux: 1, uy: 0, sure: 0.9 }] as Found['holes'] }));
    expect(got.gaps).toEqual([]);
  });

  it('снимает отметку, когда комнату поправили или удалили, и держит её, пока план прежний', () => {
    const got = read(found({ open: [true, true] }));
    const lv = { ...blankLevel('a', 'Квартира', 10, 8), rooms: got.rooms, gaps: got.gaps };
    expect(doubtsLeft(got, lv)).toEqual(got.doubts);
    const fixed = { ...lv, rooms: [{ ...got.rooms[0], at: rect(100, 100, 300, 300) }], gaps: [] };
    expect(doubtsLeft(got, fixed)).toEqual({});
  });

  it('переносит щиток и точки вместе с выровненным и обрезанным снимком', () => {
    const lv = { ...blankLevel('a', 'Квартира', 10, 8), panels: [{ board: '', x: 500, y: 400 }] };
    const got = carried(lv, { warp: [1, 0, -50, 0, 1, -20, 0, 0, 1], from: [W, H], size: [400, 300] });
    expect(got.panels[0]).toMatchObject({ x: 500, y: 450 });
    expect(got.ratio).toBeCloseTo(0.75);
  });
});
