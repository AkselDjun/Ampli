import { describe, expect, it } from 'vitest';
import type { Word } from '../../core/panelsight';
import type { SeenDev } from '../../core/panelread';
import { addSeen, devsOf } from '../../core/panelread';
import { startPart } from '../../core/partedit';
import { LONG_ROW, MIXED, ONE_RCBO, ONE_RCD, RCBOS, THREE_POLE, TWO_POLE } from './panelWords';

const name = (d: SeenDev): string => d.kind + ' ' + (d.curve ?? '') + (d.In ?? '?') + (d.ma ? ' ' + d.ma : '') + ' x' + d.mod;
const word = (t: string, x: number, y = 100, h = 30): Word => ({ t, p: 0.95, x, y, w: h * t.length * 0.5, h });

describe('аппараты щитка по надписям на снимке', () => {
  it('автоматы, УЗО и двухполюсный вводной в одном ряду', () => {
    expect(devsOf(MIXED).map(name)).toEqual(['mcb C16 x1', 'mcb C16 x1', 'mcb C25 x1', 'mcb C20 x1', 'rcd 40 30 x2', 'in C40 x2']);
  });

  it('автомат с током утечки рядом это дифавтомат', () => {
    expect(devsOf(RCBOS).map(name)).toEqual(['rcbo C40 30 x2', 'rcbo C40 30 x2', 'rcbo C40 30 x2']);
    expect(devsOf(ONE_RCBO).map(name)).toEqual(['rcbo C16 30 x2']);
  });

  it('номинал без кривой с током утечки это УЗО', () => {
    expect(devsOf(ONE_RCD).map(name)).toEqual(['rcd 40 30 x2']);
  });

  it('трёхполюсный автомат шире однополюсного', () => {
    const d = devsOf(THREE_POLE);
    expect(name(d[0])).toBe('in C32 x3');
    expect(d.slice(1).map(x => [x.kind, x.In])).toEqual([['mcb', 10], ['rcbo', 16]]);
  });

  it('ширина считается по высоте надписи, когда все аппараты двухполюсные', () => {
    expect(devsOf(TWO_POLE).map(name)).toEqual(['in C32 x2', 'mcb C25 x2', 'mcb C25 x2', 'mcb C25 x2']);
  });

  it('непрочитанный номинал остаётся неизвестным, а не угадывается', () => {
    const d = devsOf(LONG_ROW);
    expect(name(d[0])).toBe('rcd 100 100 x2');
    expect(d).toHaveLength(13);
    expect(d.slice(1).filter(x => x.In === 10)).toHaveLength(9);
    expect(d.slice(1).filter(x => x.In === undefined)).toHaveLength(3);
  });

  it('ряды идут сверху вниз, аппараты слева направо', () => {
    const w = [word('C10', 400, 900), word('B6', 200, 905), word('C25', 420, 110), word('С16', 220, 100)];
    expect(devsOf(w).map(x => x.In)).toEqual([16, 25, 6, 10]);
  });

  it('повтор номинала на одном аппарате не даёт второго', () => {
    expect(devsOf([word('C16', 100), word('C16', 110, 170), word('C10', 300)]).map(x => x.In)).toEqual([16, 10]);
  });

  it('артикулы, ток отключения и напряжение номиналом не считаются', () => {
    expect(devsOf(['C201', '4500', '230/400', 'BA47-29', '6000', 'CE', 'B1-033', '2CSP202', 'C4500', 'S201', '1Y11'].map((t, i) => word(t, 100 + i * 200)))).toEqual([]);
    expect(devsOf([])).toEqual([]);
  });

  it('номинал не из ряда остаётся неизвестным', () => {
    expect(devsOf([word('C18', 100), word('C16', 300)]).map(x => x.In)).toEqual([undefined, 16]);
  });

  it('уставка читается в миллиамперах и амперах', () => {
    const ma = (t: string) => devsOf([word('C16', 100), word(t, 110, 140)])[0].ma;
    expect(['30mA', '30 мА', 'IΔn 0,01A', '0.3A', '0.03A', '100mA'].map(ma)).toEqual([30, 30, 10, 300, 30, 100]);
  });
});

describe('надписи с настоящих снимков', () => {
  const rated = (t: string) => devsOf([word(t, 100)]).map(d => (d.curve ?? '') + (d.In ?? '?'));

  it('номинал после марки аппарата', () => {
    expect(['V3 C63', 'C60H-DC C 6A', 'C80H-DC C 10A'].map(rated)).toEqual([['C63'], ['C6'], ['C10']]);
    expect(rated('2.5 kA with D40')).toEqual([]);
  });

  it('знак CE, слипшийся с номиналом', () => {
    expect(['C32CE', 'C2OCE', 'CIOCE', 'C1OCE'].map(rated)).toEqual([['C32'], ['C20'], ['C10'], ['C10']]);
    expect(rated('C6OCE')).toEqual(['C?']);
  });

  it('подчёркивание и точка рядом с номиналом', () => {
    expect(devsOf([word('B6_I Δn= 0.03 A', 100)]).map(name)).toEqual(['rcbo B6 30 x2']);
    expect(devsOf([word('63.A/IΔn0.03A', 100)]).map(name)).toEqual(['rcd 63 30 x2']);
  });

  it('клеммы C1 и C2 не автоматы, а два автомата C2 остаются с неизвестным номиналом', () => {
    expect(devsOf([word('C20', 100), word('C1', 400), word('C2', 470)]).map(d => d.In)).toEqual([20]);
    expect(devsOf([word('C20', 100), word('C1 C2', 500)]).map(d => d.In)).toEqual([20]);
    expect(devsOf([word('C16', 100), word('C2', 300), word('C2', 500)]).map(d => d.In)).toEqual([16, undefined, undefined]);
  });

  it('ток утечки остаётся у своего дифавтомата, а не уходит к соседу справа', () => {
    const w = [word('C16', 521, 388, 15), word('an:0.03A', 670, 437, 14), word('C10', 777, 389, 15), word('C10', 858, 389, 15)];
    expect(devsOf(w).map(d => d.ma)).toEqual([30, undefined, undefined]);
  });

  it('отключающая способность справа на дифавтомате не даёт лишнего аппарата', () => {
    const w = [
      word('B16', 290, 853, 26), word('IAn-0.03A', 356, 915, 20), word('6000', 442, 831, 21),
      word('B 16', 820, 855, 25), word('0.03A', 886, 917, 20), word('6000', 971, 834, 20),
      word('B16', 1186, 617, 30), word('6000', 1193, 700, 25), word('B10', 1373, 617, 31), word('6000', 1377, 701, 23)
    ];
    expect(devsOf(w).map(d => (d.In ?? '?') + (d.ma ? '/' + d.ma : ''))).toEqual(['16/30', '16/30', '16', '10']);
  });
});

describe('перенос в проект', () => {
  const seen = devsOf(MIXED);

  it('добавляет подтверждённые аппараты и заполняет вводной', () => {
    const p = addSeen(startPart({ scen: 'panel' }), seen);
    const inputs = p.devs.filter(d => d.kind === 'in');
    expect(inputs).toHaveLength(1);
    expect(inputs[0]).toMatchObject({ In: 40, sure: 'yes', act: 'keep' });
    expect(p.devs.filter(d => d.kind === 'mcb').map(d => d.In)).toEqual(expect.arrayContaining([16, 16, 25, 20]));
    expect(p.devs.find(d => d.kind === 'rcd')).toMatchObject({ In: 40, ma: 30, mod: 2 });
  });

  it('аппарат без номинала остаётся неизвестным', () => {
    const p = addSeen(startPart({ scen: 'panel' }), [{ kind: 'mcb', mod: 1, x: 0, y: 0 }]);
    const d = p.devs[p.devs.length - 1];
    expect(d.In).toBeUndefined();
    expect(d.kind).toBe('mcb');
  });
});
