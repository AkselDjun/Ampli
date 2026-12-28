import { describe, expect, it } from 'vitest';
import type { Seen } from '../../core/planfind';
import { findPlan, holesOf, planFrame, planOnly } from '../../core/planfind';
import { sizesOf } from '../../core/plansigns';
import { applied, planFrom } from '../../core/planread';

const W = 600;
const H = 440;
const PIXEL_WORK_MS = 30_000;

type Box = [number, number, number, number];
type Kind = 'wall' | 'door' | 'win';

function seen(list: [Kind, Box][], w = W, h = H): Seen {
  const s: Seen = { w, h, wall: new Uint8Array(w * h), door: new Uint8Array(w * h), win: new Uint8Array(w * h) };
  for (const [k, [l, t, r, b]] of list) for (let y = t; y < b; y++) for (let x = l; x < r; x++) {
    s.wall[y * w + x] = 0;
    s.door[y * w + x] = 0;
    s.win[y * w + x] = 0;
    s[k][y * w + x] = 240;
  }
  return s;
}

const FLAT: [Kind, Box][] = [
  ['wall', [50, 50, 550, 60]], ['wall', [50, 380, 550, 390]], ['wall', [50, 50, 60, 390]], ['wall', [540, 50, 550, 390]],
  ['wall', [300, 50, 308, 390]], ['wall', [300, 220, 550, 228]],
  ['door', [300, 100, 308, 144]], ['door', [300, 300, 308, 344]],
  ['win', [120, 50, 210, 60]], ['win', [390, 380, 470, 390]]
];

const areaOf = (at: number[]): number => {
  let n = 0;
  for (let i = 0; i < at.length; i += 2) {
    const j = (i + 2) % at.length;
    n += at[i] * at[j + 1] - at[j] * at[i + 1];
  }
  return Math.abs(n / 2);
};

describe('план по разметке стен и проёмов', { timeout: PIXEL_WORK_MS }, () => {
  it('находит три комнаты по внутренней стороне стен', () => {
    const { rooms } = findPlan(seen(FLAT));
    const areas = rooms.map(areaOf).sort((a, b) => a - b);
    expect(rooms).toHaveLength(3);
    [232 * 152, 232 * 160, 240 * 320].forEach((v, i) => expect(Math.abs(areas[i] / v - 1)).toBeLessThan(0.03));
  });

  it('ставит двери и окна в стены с точной шириной', () => {
    const { holes } = findPlan(seen(FLAT));
    const of = (k: 'door' | 'win') => holes.filter(q => q.k === k).map(q => Math.round(q.len)).sort((a, b) => a - b);
    expect(of('door')).toEqual([44, 44]);
    expect(of('win')).toEqual([80, 90]);
    expect(holes.filter(q => q.k === 'door').every(q => Math.abs(q.uy) > 0.99)).toBe(true);
  });

  it('широкий проход без двери между комнатами отмечает, сплошную стену нет', () => {
    const open: [Kind, Box][] = [
      ['wall', [50, 50, 550, 60]], ['wall', [50, 380, 550, 390]], ['wall', [50, 50, 60, 390]], ['wall', [540, 50, 550, 390]],
      ['wall', [300, 50, 308, 170]], ['wall', [300, 230, 308, 390]], ['door', [120, 380, 164, 390]]
    ];
    const got = findPlan(seen(open));
    expect(got.rooms).toHaveLength(2);
    expect(got.passes).toHaveLength(1);
    expect(got.passes[0].x).toBeCloseTo(304, -1);
    expect(got.passes[0].y).toBeCloseTo(200, -1);
    expect(got.passes[0].len).toBeCloseTo(60, -1);
    expect(findPlan(seen(FLAT)).passes).toEqual([]);
  });

  it('дотягивает проём, увиденный частично, до краёв стены', () => {
    const s = seen(FLAT);
    for (let y = 100; y < 144; y++) for (let x = 300; x < 308; x++) if (y < 110 || y > 134) s.door[y * W + x] = 0;
    const door = holesOf(s, 9).find(q => q.k === 'door' && q.y < 200);
    expect(door?.len).toBeGreaterThan(41);
    expect(door?.len).toBeLessThan(47);
  });

  it('две двери, слитые у угла в одно пятно, разделяет', () => {
    const s = seen([
      ['wall', [50, 50, 550, 60]], ['wall', [50, 380, 550, 390]], ['wall', [50, 50, 60, 390]], ['wall', [540, 50, 550, 390]],
      ['wall', [300, 50, 308, 390]], ['wall', [300, 220, 550, 228]],
      ['door', [300, 170, 308, 228]], ['door', [308, 220, 360, 228]]
    ]);
    const doors = holesOf(s, 9).filter(q => q.k === 'door');
    expect(doors.map(q => [Math.abs(q.ux) > 0.9 ? 'вдоль' : 'поперёк', Math.round(q.len / 10)]).sort()).toEqual([['вдоль', 6], ['поперёк', 6]]);
  });

  it('балконную дверь и окно рядом не растягивает друг на друга', () => {
    const s = seen([...FLAT, ['door', [210, 50, 236, 60]]]);
    const near = holesOf(s, 9).filter(q => q.y < 60 && q.x < 300);
    expect(near.map(q => [q.k, Math.round(q.x), Math.round(q.len)]).sort()).toEqual([['door', 223, 26], ['win', 165, 90]]);
  });

  it('дверь тянется до стены через крупинку окна', () => {
    const s = seen([...FLAT, ['win', [300, 130, 308, 133]]]);
    for (let y = 122; y < 144; y++) for (let x = 300; x < 308; x++) s.door[y * W + x] = 0;
    const door = holesOf(s, 9).find(q => q.k === 'door' && q.y < 200);
    expect(Math.round(door?.len ?? 0)).toBe(44);
  });

  it('отбрасывает рамку листа и мелкий мусор', () => {
    const frame: [Kind, Box][] = [['wall', [2, 2, 798, 5]], ['wall', [2, 595, 798, 598]], ['wall', [2, 2, 5, 598]], ['wall', [795, 2, 798, 598]], ['wall', [700, 500, 712, 506]]];
    const s = seen([...frame, ...FLAT], 800, 600);
    const [l, t, r, b] = planFrame(s);
    expect([l > 5, t > 5, r < 620, b < 460]).toEqual([true, true, true, true]);
    expect(planOnly(s).wall[3 * 800 + 400]).toBe(0);
    expect(findPlan(s).rooms).toHaveLength(3);
  });

  it('закрывает широкий разрыв в наружной стене и помечает комнату', () => {
    const s = seen([...FLAT, ['wall', [50, 100, 60, 280]]]);
    for (let y = 100; y < 280; y++) for (let x = 50; x < 60; x++) s.wall[y * W + x] = 0;
    const { rooms, open } = findPlan(s);
    expect(rooms).toHaveLength(3);
    expect(open.filter(Boolean)).toHaveLength(1);
    expect(Math.max(...rooms.map(areaOf)) / (240 * 320)).toBeLessThan(1.05);
  });

  it('не считает комнатой угол между двумя наружными стенами', () => {
    const corner: [Kind, Box][] = [['wall', [50, 50, 300, 60]], ['wall', [50, 50, 60, 390]], ['wall', [50, 380, 550, 390]], ['wall', [290, 50, 300, 220]], ['wall', [290, 210, 550, 220]], ['wall', [540, 210, 550, 390]], ['win', [120, 50, 210, 60]], ['door', [50, 200, 60, 244]], ['door', [540, 280, 550, 324]]];
    expect(findPlan(seen(corner)).rooms).toHaveLength(1);
  });

  it('собирает большую комнату, даже если масштаб угадан с ошибкой', () => {
    const hall: [Kind, Box][] = [['wall', [10, 10, 590, 18]], ['wall', [10, 420, 590, 428]], ['wall', [10, 10, 18, 428]], ['wall', [582, 10, 590, 428]], ['door', [100, 10, 116, 18]], ['door', [300, 10, 316, 18]]];
    expect(findPlan(seen(hall)).rooms).toHaveLength(1);
  });

  it('не берёт отдельно стоящую рамку, а второй этаж на том же листе берёт', () => {
    const box = (l: number, t: number, r: number, b: number): [Kind, Box][] => [['wall', [l, t, r, t + 10]], ['wall', [l, b - 10, r, b]], ['wall', [l, t, l + 10, b]], ['wall', [r - 10, t, r, b]], ['door', [l + 40, t, l + 80, t + 10]]];
    expect(findPlan(seen([...box(20, 20, 260, 260), ...box(330, 330, 400, 400)])).rooms).toHaveLength(1);
    expect(findPlan(seen([...box(20, 20, 180, 260), ...box(420, 20, 580, 260)])).rooms).toHaveLength(2);
  });

  it('проход без двери делит комнаты, а широкий проём оставляет одну', () => {
    const two = (gap: number): [Kind, Box][] => [['wall', [20, 20, 580, 30]], ['wall', [20, 390, 580, 400]], ['wall', [20, 20, 30, 400]], ['wall', [570, 20, 580, 400]], ['wall', [295, 20, 305, 210 - gap / 2]], ['wall', [295, 210 + gap / 2, 305, 400]], ['door', [60, 20, 100, 30]], ['door', [400, 20, 440, 30]]];
    expect(findPlan(seen(two(50))).rooms).toHaveLength(2);
    expect(findPlan(seen(two(160))).rooms).toHaveLength(1);
  });

  it('собирает комнату, когда штриховка стен видна бледно', () => {
    const s = seen([
      ['wall', [50, 50, 550, 66]], ['wall', [50, 374, 550, 390]], ['wall', [50, 50, 66, 390]], ['wall', [534, 50, 550, 390]]
    ]);
    const pale = ([l, t, r, b]: Box, v: number) => { for (let y = t; y < b; y++) for (let x = l; x < r; x++) s.wall[y * W + x] = v; };
    pale([110, 50, 480, 66], 50);
    pale([110, 374, 400, 390], 50);
    pale([400, 374, 480, 390], 0);
    pale([200, 180, 300, 190], 50);
    const { rooms } = findPlan(s);
    expect(rooms).toHaveLength(1);
    expect(Math.abs(areaOf(rooms[0]) / (468 * 308) - 1)).toBeLessThan(0.05);
  });

  it('собирает одну комнату с рисунка, где от двери видны только обрывки', () => {
    const s = seen([
      ['wall', [56, 54, 908, 82]], ['wall', [56, 615, 668, 642]], ['wall', [830, 615, 908, 642]], ['wall', [56, 54, 82, 642]], ['wall', [878, 54, 908, 642]],
      ['win', [56, 160, 82, 236]], ['door', [56, 509, 78, 526]], ['door', [668, 630, 694, 642]]
    ], 960, 689);
    const { rooms, mm } = findPlan(s);
    expect(rooms).toHaveLength(1);
    expect(Math.abs(areaOf(rooms[0]) / (796 * 533) - 1)).toBeLessThan(0.05);
    expect(mm).toBeLessThan(20);
  });

  it('на пустой разметке ничего не придумывает', () => {
    expect(findPlan(seen([]))).toMatchObject({ rooms: [], holes: [] });
  });
});

describe('перенос найденного на план', { timeout: PIXEL_WORK_MS }, () => {
  const id = (): (() => string) => {
    let n = 0;
    return () => 'n' + ++n;
  };

  it('ставит масштаб по площадям и проёмы в стены комнат', () => {
    const found = findPlan(seen(FLAT));
    const signs = found.rooms.map(at => {
      const xs = at.filter((_, i) => i % 2 === 0);
      const ys = at.filter((_, i) => i % 2 === 1);
      return { t: (areaOf(at) * 0.0004).toFixed(1), x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, h: 12, up: false };
    });
    const sizes = sizesOf(found.rooms, signs, found.mm);
    const got = planFrom(found, sizes, ['Кухня', 'Кухня', ''], W, H, id());
    expect(got.rooms.map(r => r.name)).toEqual(['Кухня', 'Кухня 2', 'Помещение 3']);
    expect(got.gaps.filter(g => g.k === 'door')).toHaveLength(2);
    expect(got.gaps.filter(g => g.k === 'win')).toHaveLength(2);
    expect(sizes).not.toBeNull();
    expect(Math.abs((sizes?.mm ?? 0) / 20 - 1)).toBeLessThan(0.03);
    expect(got.cal).toBeDefined();
  });

  it('без подписей масштаб не придумывает', () => {
    const found = findPlan(seen(FLAT));
    expect(planFrom(found, null, [], W, H, id()).cal).toBeUndefined();
  });

  it('переносит уже поставленные точки на обрезанный снимок', () => {
    const got = planFrom(findPlan(seen(FLAT)), null, [], W, H, id());
    const lv = { id: 'a', name: 'План', img: 'old', ratio: 1, ceil: 2700, panels: [{ board: '', x: 500, y: 500 }], pts: [], boxes: [] };
    const next = applied(lv, { ...got, warp: [1, 0, -100, 0, 1, -100, 0, 0, 1], from: [1000, 1000], size: [800, 400] }, 'new');
    expect(next).toMatchObject({ img: 'new', ratio: 0.5, panels: [{ x: 500, y: 500 }] });
    expect(next.rooms).toHaveLength(3);
  });
});
