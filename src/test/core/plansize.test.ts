import { describe, expect, it } from 'vitest';
import type { PlanGap, PlanLevel } from '../../core/planpoints';
import { normPlan } from '../../core/planpoints';
import { setCal, turnLevel } from '../../core/planedit';
import { dropRoom, gapFaces, gapWay, rectAt, reshapeRoom, roomGaps, roomArea } from '../../core/roomplan';
import type { Rect } from '../../core/roomplan';
import { gapRooms, guess, hasOuter, isSized, lacksOf, setSide, sideOf, sidesOf, solveSides, typicalSwing } from '../../core/plansize';

const room = (id: string, name: string, box: Rect) => ({ id, name, at: rectAt(box) });
const level = (more: Partial<PlanLevel> = {}): PlanLevel => ({
  id: 'lv', name: 'Квартира', ratio: 1, cal: [0, 0, 1000, 0, 10000], ceil: 2700, boxes: [], panels: [], pts: [],
  rooms: [room('k', 'Кухня', [100, 100, 500, 400]), room('b', 'Ванная', [515, 100, 700, 400])],
  gaps: [{ id: 'd', k: 'door', x: 500, y: 250, w: 70, v: true }, { id: 'w', k: 'win', x: 300, y: 100, w: 140 }],
  ...more
});
const L = [100, 100, 500, 100, 500, 250, 350, 250, 350, 400, 100, 400];
const must = <T>(v: T | null | undefined): T => {
  if (v === null || v === undefined) throw new Error('пусто');
  return v;
};
const roomOf = (lv: PlanLevel, id: string) => must(lv.rooms?.find(r => r.id === id));

describe('вписанные размеры стен', () => {
  it('одна вписанная длина меняет и противоположную стену, левый верхний угол на месте', () => {
    const lv = must(setSide(level(), 'k', 0, 4123));
    const [a, b, c, d] = sidesOf(roomOf(lv, 'k').at, 10);
    [a, c].forEach(v => expect(Math.abs(v - 4123)).toBeLessThan(1));
    [b, d].forEach(v => expect(v).toBeCloseTo(3000));
    expect(roomOf(lv, 'k').at.slice(0, 2)).toEqual([100, 100]);
    expect(roomOf(lv, 'k').sz).toEqual([4123, 0, 0, 0]);
  });

  it('у комнаты с нишей любая стена получает вписанную длину с точностью до миллиметра', () => {
    const want = [4050, 1480, 1520, 1530, 0, 0];
    const lv = want.reduce((q, v, i) => (v ? must(setSide(q, 'k', i, v)) : q), level({ rooms: [{ id: 'k', name: 'Гостиная', at: L }] }));
    sidesOf(roomOf(lv, 'k').at, 10).forEach((v, i) => { if (want[i]) expect(Math.abs(v - want[i])).toBeLessThanOrEqual(1); });
    expect(isSized(roomOf(lv, 'k'))).toBe(true);
    expect(lacksOf(lv).some(q => q.k === 'clash')).toBe(false);
  });

  it('косая стена сохраняет направление', () => {
    const at = [0, 0, 400, 0, 300, 300, 0, 300];
    const s = must(solveSides(at, [0, 0, 3300, 0], 10));
    expect(sidesOf(s.at, 10)[2]).toBeCloseTo(3300, -1);
    const [dx, dy] = [s.at[4] - s.at[2], s.at[5] - s.at[3]];
    expect(dx / dy).toBeCloseTo(-1 / 3, 2);
  });

  it('спорящие размеры названы вместе с расхождением', () => {
    const lv = must(setSide(must(setSide(level(), 'k', 0, 4000)), 'k', 2, 4060));
    const bad = lacksOf(lv).find(q => q.k === 'clash');
    expect(bad).toMatchObject({ id: 'k', sides: [0, 2] });
    expect(bad?.k === 'clash' && bad.off).toBeCloseTo(60);
    expect(lacksOf(must(setSide(lv, 'k', 2, 4004))).some(q => q.k === 'clash')).toBe(false);
  });

  it('дверь остаётся на стене, невозможный размер не принимается', () => {
    const lv = must(setSide(level(), 'k', 0, 3900));
    const d = must(lv.gaps?.find(g => g.id === 'd'));
    expect(d.x).toBeCloseTo(490);
    expect(setSide(level({ rooms: [{ id: 'k', name: '', at: L }] }), 'k', 2, 9000)).toBeNull();
    expect(setSide(level(), 'нет', 0, 3000)).toBeNull();
  });

  it('новый масштаб не меняет вписанных метров', () => {
    const lv = must(setSide(must(setSide(level(), 'k', 0, 4100)), 'k', 1, 3050));
    const next = setCal({ levels: [lv] }, 0, [0, 0, 1000, 0, 12000]).levels[0];
    const [a, b] = sidesOf(roomOf(next, 'k').at, 12);
    expect(Math.abs(a - 4100)).toBeLessThan(2);
    expect(Math.abs(b - 3050)).toBeLessThan(2);
  });

  it('перетащенный угол снимает размер только со своих стен', () => {
    const lv = must(setSide(must(setSide(level(), 'k', 0, 4000)), 'k', 1, 3000));
    const next = reshapeRoom(lv, 'k', rectAt([100, 100, 500, 420]));
    expect(roomOf(next, 'k').sz).toEqual([4000, 0, 0, 0]);
  });
});

describe('чего не хватает', () => {
  it('список называет размеры, стены, потолок, проёмы и стороны света', () => {
    expect(lacksOf(level()).map(q => q.k)).toEqual(['size', 'out', 'ceil', 'tall', 'swing', 'north']);
    expect(lacksOf(level({ cal: undefined }))).toEqual([]);
    expect(lacksOf(level({ rooms: undefined }))).toEqual([]);
  });

  it('типовое значение убирает строку, вписанное человеком не трогает', () => {
    const own = level({ gaps: [{ id: 'w', k: 'win', x: 300, y: 100, w: 140, h: 1600 }, { id: 'd', k: 'door', x: 500, y: 250, w: 70, v: true }] });
    const next = (['out', 'ceil', 'tall', 'swing', 'size'] as const).reduce(guess, own);
    expect(lacksOf(next).map(q => q.k)).toEqual(['north']);
    expect(next.gaps?.[0]).toMatchObject({ h: 1600, b: 900 });
    expect(next).toMatchObject({ out: 400, ceil: 2700, ceilOk: true });
  });

  it('комната без двери названа: в неё не войти в 3D', () => {
    const ways = (gaps: PlanGap[]) => lacksOf(level({ gaps })).find(q => q.k === 'way');
    expect(ways([])).toEqual({ k: 'way', ids: ['b'] });
    expect(ways([{ id: 'w', k: 'win', x: 500, y: 250, w: 70, v: true }])).toEqual({ k: 'way', ids: ['b'] });
    expect(ways([{ id: 'd', k: 'door', x: 500, y: 250, w: 70, v: true, o: 0 }])).toBeUndefined();
    expect(lacksOf(level({ rooms: [room('k', 'Кухня', [100, 100, 500, 400])], gaps: [] })).some(q => q.k === 'way')).toBe(false);
  });

  it('площадь с плана сверяется с размерами', () => {
    const with_ = (area: number) => lacksOf(level({ rooms: [{ ...room('k', 'Кухня', [100, 100, 500, 400]), area }] })).find(q => q.k === 'area');
    expect(with_(12.1)).toBeUndefined();
    expect(with_(10.3)).toMatchObject({ said: 10.3, got: roomArea(rectAt([100, 100, 500, 400]), 10) });
  });

  it('помещение, зашедшее на соседнее, названо с глубиной', () => {
    const lv = level({ rooms: [room('k', 'Кухня', [100, 100, 520, 400]), room('b', 'Ванная', [515, 100, 700, 400])] });
    const bad = lacksOf(lv).find(q => q.k === 'over');
    expect(bad).toMatchObject({ id: 'k', other: 'b' });
    expect(bad?.k === 'over' && bad.off).toBeCloseTo(50);
  });

  it('балкон с ограждением наружных стен не требует', () => {
    expect(hasOuter(level())).toBe(true);
    expect(hasOuter(level({ rooms: [{ ...room('k', 'Балкон', [100, 100, 500, 400]), rail: 1100 }] }))).toBe(false);
  });
});

describe('проёмы', () => {
  it('дверь прорезает свою стену и стену напротив, а третью не трогает', () => {
    const lv = level({
      rooms: [room('h', 'Коридор', [100, 100, 500, 400]), room('c', 'Гардероб', [100, 407, 500, 430]), room('s', 'Спальня', [100, 437, 500, 700])],
      gaps: [{ id: 'd', k: 'door', x: 300, y: 407, w: 80 }]
    });
    const g = must(lv.gaps)[0];
    expect(gapFaces(lv, g).map(f => f.room)).toEqual([1, 0]);
    expect(must(lv.rooms).map(r => roomGaps(lv, r).length)).toEqual([1, 1, 0]);
    expect(dropRoom(lv, 's').gaps).toHaveLength(1);
  });

  it('типовая дверь ванной открывается наружу, петли у ближнего угла', () => {
    const lv = level({ gaps: [{ id: 'd', k: 'door', x: 500, y: 150, w: 70, v: true }] });
    const g = must(lv.gaps)[0];
    const [plus, minus] = gapRooms(lv, g);
    expect([plus, minus].sort()).toEqual([0, 1]);
    const o = typicalSwing(lv, g);
    expect([plus, minus][sideOf(o)]).toBe(0);
    expect(o % 2).toBe(1);
  });

  it('после четырёх поворотов плана дверь открывается туда же', () => {
    const side = (lv: PlanLevel): number => {
      const g = must(lv.gaps)[0];
      return gapRooms(lv, g)[sideOf(must(g.o))];
    };
    const end = (lv: PlanLevel): number[] => {
      const g = must(lv.gaps)[0];
      const w = gapWay(g);
      const s = must(g.o) % 2 ? -1 : 1;
      return [g.x + w[0] * s * 10, g.y + w[1] * s * 10];
    };
    ([1, 2, 3, 4] as const).forEach(o => {
      const lv = level({ gaps: [{ id: 'd', k: 'door', x: 507, y: 250, w: 70, v: true, o } as PlanGap] });
      let now = lv;
      for (let k = 0; k < 4; k++) {
        const [x, y] = end(now);
        now = turnLevel(now);
        expect(side(now)).toBe(side(lv));
        const [nx, ny] = end(now);
        expect(nx).toBeCloseTo(1000 - y, 0);
        expect(ny).toBeCloseTo(x, 0);
      }
    });
  });
});

describe('новые поля плана при загрузке', () => {
  it('хорошие значения остаются, плохие отбрасываются', () => {
    const lv = {
      ...level(), out: 380, ceilOk: true, north: 400,
      rooms: [{ ...room('k', 'Кухня', [100, 100, 500, 400]), sz: [4000, 0, 0, 0], area: 12, ceil: 2500, rail: 1100, f: 'oak', c: 'sage' }, { ...room('b', 'Ванная', [515, 100, 700, 400]), sz: [1, 2], f: 'золото' }],
      gaps: [{ id: 'd', k: 'door', x: 500, y: 250, w: 70, v: true, o: 3 }, { id: 'w', k: 'win', x: 300, y: 100, w: 140, o: 2 }],
      items: [{ id: 'i', k: 'bed', x: 300, y: 300, w: 1600, d: 2000, h: 900, a: -90 }, { id: 'j', k: 'танк', x: 1, y: 1, w: 1, d: 1, h: 1 }]
    };
    const q = must(normPlan({ levels: [lv] }, () => undefined)).levels[0];
    expect(q).toMatchObject({ out: 380, ceilOk: true, north: 40, items: [{ id: 'i', k: 'bed', a: 270 }] });
    expect(q.items).toHaveLength(1);
    expect(q.rooms?.[0]).toMatchObject({ sz: [4000, 0, 0, 0], area: 12, ceil: 2500, rail: 1100, f: 'oak', c: 'sage' });
    expect(q.rooms?.[1]).toEqual(room('b', 'Ванная', [515, 100, 700, 400]));
    expect(q.gaps?.map(g => g.o)).toEqual([3, undefined]);
  });

  it('старый план читается без новых полей', () => {
    expect(must(normPlan({ levels: [level()] }, () => undefined)).levels[0]).toEqual(level());
  });
});
