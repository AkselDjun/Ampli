import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { coilCount, coilPlan, sameCuts, coilText, cutPieces } from '../../core/coils';
import { contentFor, defaultCfg, mkLine } from '../../core/templates';
import type { Line } from '../../core/types';

const sock = (len: number, o: Partial<Line> = {}): Line => ({ ...mkLine('Розетки', 'socket', len, [['Чайник', 2000, 1]]), ...o });
const calc = (ls: Line[]) => calcAll(ls, defaultCfg());

describe('куски кабеля', () => {
  it('каждая группа даёт кусок с запасом 10 %, округлённый вверх до метра', () => {
    expect(cutPieces(calc([sock(18), sock(10)]))).toEqual([
      { cable: 'ВВГнг(А)-LS 3×2,5', pieces: [{ no: 'Г1', name: 'Розетки', m: 20 }, { no: 'Г2', name: 'Розетки', m: 11 }] }
    ]);
  });

  it('отводы от коробки режутся отдельно, по одному на каждый прибор', () => {
    const l = sock(10);
    const p = cutPieces(calc([{ ...l, apps: [{ ...l.apps[0], n: 2, br: 5 }] }]))[0].pieces;
    expect(p.map(x => x.m)).toEqual([11, 6, 6]);
    expect(p[1].name).toBe('Розетки, отвод: Чайник');
  });

  it('пустая группа, нулевая длина и кабель «Уже стоит» кусков не дают', () => {
    expect(cutPieces(calc([mkLine('Пусто', 'socket', 10, []), sock(0), sock(9, { have: ['cab'] } as Partial<Line>)]))).toEqual([]);
  });
});

describe('раскрой по бухтам', () => {
  const pc = (...m: number[]) => m.map((x, g) => ({ no: 'Г' + (g + 1), name: 'Г', m: x }));

  it('длинные куски кладёт первыми, короткими заполняет остаток', () => {
    const p = coilPlan(pc(30, 20, 25, 25), 50);
    expect(p.coils.map(c => c.cuts.map(x => x.m))).toEqual([[30, 20], [25, 25]]);
    expect(p.coils.map(c => c.left)).toEqual([0, 0]);
    expect(p.over).toEqual([]);
  });

  it('кусок длиннее бухты не режет, а называет отдельно', () => {
    const p = coilPlan(pc(60, 10), 50);
    expect(p.over.map(x => x.m)).toEqual([60]);
    expect(p.coils).toHaveLength(1);
  });

  it('бухту, занятую не больше чем наполовину, предлагает купить отрезом', () => {
    const p = coilPlan(pc(40, 10, 20), 50);
    expect(p.coils.map(c => [c.part, c.size, c.left])).toEqual([[false, 50, 0], [true, 20, 0]]);
    expect(coilCount(p, 50)).toBe('1 бухта по 50 м и отрез 20 м');
    expect(coilCount(coilPlan(pc(8), 100), 100)).toBe('Отрез 8 м');
    expect(coilCount(coilPlan(pc(60), 50), 50)).toBe('Нужна бухта длиннее 50 м');
  });

  it('одинаковые куски одного отвода собраны в одну строку', () => {
    const l = sock(10);
    const c = cutPieces(calc([{ ...l, apps: [{ ...l.apps[0], n: 3, br: 5 }] }]));
    expect(sameCuts(c[0].pieces).map(x => [x.n, x.m])).toEqual([[1, 11], [3, 6]]);
    expect(coilText(c, 50)).toContain('Г1 Розетки, отвод: Чайник 3 × 6 м');
  });

  it('в шаблонах ни один кусок не потерян и бухта не переполнена', () => {
    for (const k of ['k1', 'k3', 'house'] as const) {
      const t = contentFor(k, true);
      cutPieces(calcAll(t.lines, t.cfg)).forEach(({ pieces }) => {
        [50, 100, 200].forEach(size => {
          const p = coilPlan(pieces, size);
          expect(p.coils.flatMap(c => c.cuts).length + p.over.length).toBe(pieces.length);
          p.coils.forEach(c => expect(c.cuts.reduce((s, x) => s + x.m, 0) + c.left).toBe(c.size));
          p.coils.forEach(c => expect(c.left).toBeGreaterThanOrEqual(0));
        });
      });
    }
  });

  it('текст для монтажника называет бухты, группы и остаток', () => {
    expect(coilText(cutPieces(calc([sock(18), sock(10), sock(46)])), 50)).toBe(
      'ВВГнг(А)-LS 3×2,5: 1 бухта по 50 м\nБухта 1: Г1 Розетки 20 м, Г2 Розетки 11 м. Остаток 19 м\nДлиннее бухты: Г3 Розетки 51 м'
    );
  });
});
