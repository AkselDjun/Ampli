import { describe, expect, it } from 'vitest';
import { calcAll, loopOhm } from '../../core/calc';
import { breakerState, faultCase, faultLines, faultText } from '../../core/fault';
import { defaultCfg, mkLine } from '../../core/templates';

const flat = () => calcAll([
  { ...mkLine('Розетки кухни', 'socket', 20, [['Чайник', 2000, 1]]), zone: 'Кухня' },
  { ...mkLine('Свет кухни', 'light', 15, [['Светильник', 100, 1]]), zone: 'Кухня' },
  { ...mkLine('Розетки комнаты', 'socket', 25, [['Телевизор', 200, 1]]), zone: 'Комната' }
], defaultCfg());

describe('автомат при токе КЗ по ГОСТ IEC 60898-1', () => {
  it('C16 отключается мгновенно от 10 In, может от 5 In, ниже только с задержкой', () => {
    expect(breakerState('C', 16, 160)).toBe('trip');
    expect(breakerState('C', 16, 100)).toBe('maybe');
    expect(breakerState('C', 16, 79)).toBe('hold');
  });
  it('B мгновенно от 5 In, D от 20 In', () => {
    expect(breakerState('B', 16, 80)).toBe('trip');
    expect(breakerState('B', 16, 47)).toBe('hold');
    expect(breakerState('D', 16, 300)).toBe('maybe');
    expect(breakerState('D', 16, 320)).toBe('trip');
  });
});

describe('живая проверка селективности', () => {
  it('предлагает только группы с автоматом', () => {
    const a = flat();
    expect(faultLines(a)).toHaveLength(3);
  });

  it('у щитка ток КЗ задаёт петля сети, цепочка идёт от ввода к группе', () => {
    const a = flat();
    const id = a.rows[0].l.id;
    const f = faultCase(a, id, 0, 'ln');
    expect(f).not.toBeNull();
    if (!f) return;
    expect(f.ik).toBeCloseTo(230 / 0.3, 3);
    expect(f.chain.map(x => x.role)).toEqual(['in', 'uzo', 'group']);
    expect(f.chain[0].i).toBe(a.devs.findIndex(d => d.kind === 'in'));
    expect(f.chain[2].i).toBe(a.devs.findIndex(d => d.lid === id));
  });

  it('КЗ фаза-ноль у щитка выбивает и группу, и ввод: селективности нет', () => {
    const a = flat();
    const f = faultCase(a, a.rows[0].l.id, 0, 'ln');
    if (!f) throw new Error('no case');
    const inIn = a.inIn as number;
    expect(f.ik).toBeGreaterThanOrEqual(10 * inIn);
    expect(f.chain[0].state).toBe('trip');
    expect(f.chain[1].state).toBe('none');
    expect(f.chain[2].state).toBe('trip');
    expect(f.verdict).toBe('none');
    expect(f.lost.groups).toHaveLength(3);
    expect(faultText(f)).toContain('весь щиток');
  });

  it('в конце длинной линии отключается только автомат группы', () => {
    const a = calcAll([
      { ...mkLine('Розетки', 'socket', 40, [['Чайник', 2000, 1]]), zone: 'Кухня' },
      { ...mkLine('Свет', 'light', 10, [['Светильник', 100, 1]]), zone: 'Кухня' },
      { ...mkLine('Плита', 'power', 8, [['Индукционная варочная панель', 7000, 1]]), zone: 'Плита' }
    ], { ...defaultCfg(), zs: 0.4 });
    const r = a.rows[0].r;
    const f = faultCase(a, a.rows[0].l.id, 40, 'ln');
    if (!f) throw new Error('no case');
    expect(f.ik).toBeCloseTo(230 / (0.4 + loopOhm(r.S as number, 40)), 3);
    expect(f.chain[2].state).toBe('trip');
    expect(f.chain[0].state).toBe('hold');
    expect(f.verdict).toBe('sel');
    expect(f.lost.groups).toEqual([0]);
    expect(f.safeFrom).not.toBeNull();
    expect(f.safeFrom as number).toBeLessThan(40);
    expect(faultText(f)).toContain('Селективно');
  });

  it('замыкание на корпус отключает УЗО помещения со всеми его группами', () => {
    const a = calcAll([
      { ...mkLine('Розетки', 'socket', 40, [['Чайник', 2000, 1]]), zone: 'Кухня' },
      { ...mkLine('Свет', 'light', 10, [['Светильник', 100, 1]]), zone: 'Кухня' },
      { ...mkLine('Плита', 'power', 8, [['Индукционная варочная панель', 7000, 1]]), zone: 'Плита' }
    ], { ...defaultCfg(), zs: 0.4 });
    const f = faultCase(a, a.rows[0].l.id, 40, 'pe');
    if (!f) throw new Error('no case');
    expect(f.chain[1].state).toBe('trip');
    expect(f.verdict).toBe('rcd');
    expect(f.lost.groups).toEqual([0, 1]);
    expect(f.lost.zones).toEqual(['Кухня']);
  });

  it('дифавтомат группы сам отключает замыкание на корпус', () => {
    const a = calcAll([mkLine('Розетки', 'socket', 40, [['Чайник', 2000, 1]]), mkLine('Свет', 'light', 10, [['Светильник', 100, 1]])], { ...defaultCfg(), zs: 0.4, prot: 'rcbo' });
    const f = faultCase(a, a.rows[0].l.id, 40, 'pe');
    if (!f) throw new Error('no case');
    expect(f.chain.map(x => x.role)).toEqual(['in', 'group']);
    expect(f.chain[1].state).toBe('trip');
    expect(f.lost.groups).toEqual([0]);
  });

  it('место КЗ не выходит за длину линии', () => {
    const a = flat();
    const f = faultCase(a, a.rows[0].l.id, 500, 'ln');
    expect(f?.at).toBe(20);
    expect(faultCase(a, 'нет', 0, 'ln')).toBeNull();
  });

  it('по замеру петли в конце линии ток КЗ берётся из замера', () => {
    const ls = [{ ...mkLine('Розетки', 'socket', 20, [['Чайник', 2000, 1]]), meas: { zs: '1,15' } }];
    const a = calcAll(ls as never, defaultCfg());
    const f = faultCase(a, a.rows[0].l.id, 20, 'ln');
    expect(f?.ik).toBeCloseTo(200, 3);
  });

  it('если автомат группы не отключает КЗ мгновенно, это видно в выводе', () => {
    const a = calcAll([mkLine('Розетки', 'socket', 20, [['Чайник', 2000, 1]])], { ...defaultCfg(), zs: 2 });
    const f = faultCase(a, a.rows[0].l.id, 20, 'ln');
    if (!f) throw new Error('no case');
    expect(f.chain[f.chain.length - 1].state).not.toBe('trip');
    expect(f.verdict).toBe('slow');
  });
});

describe('текст вывода', () => {
  it('при замыкании на корпус называет УЗО помещения', () => {
    const a = calcAll([
      { ...mkLine('Розетки', 'socket', 40, [['Чайник', 2000, 1]]), zone: 'Кухня' },
      { ...mkLine('Свет', 'light', 10, [['Светильник', 100, 1]]), zone: 'Кухня' },
      { ...mkLine('Плита', 'power', 8, [['Индукционная варочная панель', 7000, 1]]), zone: 'Плита' }
    ], { ...defaultCfg(), zs: 0.4 });
    const f = faultCase(a, a.rows[0].l.id, 40, 'pe');
    if (!f) throw new Error('no case');
    expect(faultText(f)).toContain('УЗО «Кухня»');
    expect(faultText(f)).toContain('без питания 2 группы (Кухня)');
  });
});
