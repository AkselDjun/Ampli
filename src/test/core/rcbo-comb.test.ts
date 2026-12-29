import { describe, expect, it } from 'vitest';
import { assembly } from '../../core/assembly';
import type { Core } from '../../core/assembly';
import { calcAll } from '../../core/calc';
import { houseSample } from '../../core/houseSample';
import { mounting } from '../../core/mounting';
import { combRuns } from '../../core/panelrel';
import { buildSpec } from '../../core/spec';
import { defaultCfg, mkLine } from '../../core/templates';
import type { Calc, Line, Phase } from '../../core/types';

const TEETH: Record<string, number> = { '1P': 1, '2P': 2, '3P': 3, '4P': 4 };

const one = (id: string, phase: Phase): Line => ({ ...mkLine('Розетки ' + id, 'socket', 10, [['Чайник', 2000, 1]], phase), id });
const three = (id: string): Line => ({ ...mkLine('Плита ' + id, 'power', 8, [['Электроплита', 9000, 1]], '3'), id });
const board = (lines: Line[], prot = 'rcbo', supply: 1 | 3 = 3): Calc => calcAll(lines, { ...defaultCfg(), supply, prot });

const combsOf = (a: Calc) => assembly(a).rails.flatMap(r => r.combs);
const wireTo = (a: Calc, to: string): Core[] => assembly(a).wires.find(w => w.to === to)?.cores.map(c => c.c) ?? [];

const wrongTeeth = (a: Calc): string[] => {
  const m = mounting(a);
  if (!m) return [];
  return assembly(a).rails.flatMap(r => r.combs).flatMap((cb, i) => {
    const cores = m.combs[i].cores;
    let at = 0;
    return cb.devs.flatMap(g => {
      const d = m.devs.find(x => x.g === g);
      const start = at;
      at += a.devs.find(x => x.lid === a.rows[Number(g.slice(1)) - 1].l.id)?.mod ?? 0;
      return (d?.top ?? []).flatMap((p, k) => {
        const tooth = cores[(start + k) % TEETH[cb.poles]];
        return (tooth === 'N') === (p.c === 'N') && (cb.poles === '3P' || tooth === p.c) ? [] : [g + ': ' + p.c + ' на зубе ' + tooth];
      });
    });
  });
};

describe('гребёнка дифавтоматов в трёхфазном щитке', () => {
  it('не объединяет двухполюсный дифавтомат с четырёхполюсным', () => {
    const a = board([three('a'), one('b', 'L1'), three('c')]);
    expect(combsOf(a)).toEqual([]);
    expect(wrongTeeth(a)).toEqual([]);
  });

  it('не объединяет двухполюсные дифавтоматы разных фаз', () => {
    expect(combsOf(board([one('a', 'L1'), one('b', 'L2'), one('c', 'L3')]))).toEqual([]);
  });

  it('ставит двухполюсные дифавтоматы одной фазы на гребёнку 2P с этой фазой', () => {
    const a = board([one('a', 'L2'), one('b', 'L2'), one('c', 'L3')]);
    expect(combsOf(a).map(c => [c.poles, c.devs])).toEqual([['2P', ['Г1', 'Г2']]]);
    expect(wireTo(a, 'гребёнка Г1–Г2')).toEqual(['L2', 'N']);
    expect(mounting(a)?.combs.map(c => c.cores)).toEqual([['L2', 'N']]);
    expect(wrongTeeth(a)).toEqual([]);
  });

  it('оставляет гребёнку 4P для четырёхполюсных дифавтоматов', () => {
    const a = board([three('a'), three('b'), one('c', 'L1')]);
    expect(combsOf(a).map(c => [c.poles, c.devs])).toEqual([['4P', ['Г1', 'Г2']]]);
    expect(wireTo(a, 'гребёнка Г1–Г2')).toEqual(['L1', 'L2', 'L3', 'N']);
    expect(wrongTeeth(a)).toEqual([]);
  });

  it('в однофазном щитке фаза из старых данных группы гребёнку не делит', () => {
    expect(combsOf(board([one('a', 'L1'), one('b', 'L2')], 'rcbo', 1)).map(c => [c.poles, c.devs])).toEqual([['2P', ['Г1', 'Г2']]]);
  });
});

describe('перемычка к одному аппарату в трёхфазном щитке', () => {
  it('несёт только фазу двухполюсного дифавтомата и N', () => {
    const a = board([three('a'), one('b', 'L2')]);
    expect(wireTo(a, 'Г1')).toEqual(['L1', 'L2', 'L3', 'N']);
    expect(wireTo(a, 'Г2')).toEqual(['L2', 'N']);
  });

  it('несёт одну фазу к однополюсному автомату', () => {
    const a = board([{ ...one('a', 'L1'), zone: 'Кухня' }, { ...one('b', 'L3'), zone: 'Кухня', dev: { poles: '1P+N' } }], 'rcd');
    expect(a.uzos.map(u => u.four)).toEqual([true]);
    expect(wireTo(a, 'Г1')).toEqual(['L1']);
    expect(wireTo(a, 'Г2')).toEqual(['L3']);
  });
});

describe('провод перемычек в спецификации', () => {
  it('растёт вместе с числом отдельных перемычек к дифавтоматам', () => {
    const note = (lines: Line[]) => buildSpec(board(lines)).filter(i => i.name.startsWith('Наконечник НШВИ 6') || i.name.startsWith('Наконечник НШВИ 4')).reduce((s, i) => s + (i.n ?? 0), 0);
    const same = [one('a', 'L1'), one('b', 'L1'), one('c', 'L1')];
    const split = [one('a', 'L1'), one('b', 'L2'), one('c', 'L3')];
    expect(note(split)).toBeGreaterThan(note(same));
  });
});

describe('пример частного дома', () => {
  const p = houseSample();
  const a = calcAll(p.lines, p.cfg, p);

  it('ни один зуб гребёнки не подаёт фазу на зажим N или чужую фазу', () => {
    expect(wrongTeeth(a)).toEqual([]);
  });

  it('объясняет, почему дифавтоматы питаются перемычками', () => {
    expect(assembly(a).notes.some(n => /дифавтомат/i.test(n) && /400 В/.test(n))).toBe(true);
  });

  it('щиток и спецификация показывают те же гребёнки, что лист сборки', () => {
    const rails = assembly(a).rails;
    let k = 0;
    const drawn = rails.flatMap(r => combRuns(a.devs, r.devs.map(() => k++)).map(run => run.map(i => 'Г' + (a.rows.findIndex(x => x.l.id === a.devs[i].lid) + 1))));
    expect(drawn).toEqual(rails.flatMap(r => r.combs.map(c => c.devs)));
    const bought = buildSpec(a).filter(i => i.name.startsWith('Шина соединительная')).reduce((s, i) => s + (i.n ?? 0), 0);
    expect(bought).toBe(drawn.length);
  });
});
