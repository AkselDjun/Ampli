import { describe, expect, it } from 'vitest';
import { assembly } from '../../core/assembly';
import { buildSteps } from '../../core/buildsteps';
import { calcAll } from '../../core/calc';
import { checksOf, tipTopic } from '../../core/checks';
import { mounting } from '../../core/mounting';
import { combRuns } from '../../core/panelrel';
import { refPrice } from '../../core/refprices';
import { bestOffers, shopQuery } from '../../core/shop';
import { buildSpec } from '../../core/spec';
import { defaultCfg, mkLine } from '../../core/templates';
import type { Calc, Cfg, Line } from '../../core/types';
import { sample } from '../demo';

const cfg = (o: Partial<Cfg> = {}): Cfg => ({ ...defaultCfg(), prot: 'rcd', ...o });
const inKitchen = (l: Line, o: Partial<Line> = {}): Line => ({ ...l, zone: 'Кухня', ...o });
const combsOf = (a: Calc) => assembly(a).rails.flatMap(r => r.combs);
const socket = (name: string, w: number, len = 10): Line => inKitchen(mkLine(name, 'socket', len, [['Чайник', w, 1]]));

describe('прибор мощнее розетки', () => {
  const line = (w: number, type: 'socket' | 'power' = 'socket') => calcAll([inKitchen(mkLine('Группа', type, 10, [['Обогреватель', w, 1]]))], cfg()).rows[0].r;
  it('даёт замечание, если один прибор берёт больше 16 А в розеточной группе', () => {
    const r = line(4000);
    expect(r.status).toBe('warn');
    const note = r.notes.find(n => n.includes('«Обогреватель»'));
    expect(note).toContain('рассчитана на 16 А');
    expect(note).toContain('17,4 А');
  });
  it('молчит до 16 А и в силовой группе', () => {
    expect(line(3600).notes.some(n => n.includes('розетк'))).toBe(false);
    expect(line(4000, 'power').notes.some(n => n.includes('бычная розетка'))).toBe(false);
  });
  it('считает ток одного прибора, а не всех одинаковых вместе', () => {
    const r = calcAll([inKitchen(mkLine('Группа', 'socket', 10, [['Обогреватель', 2000, 2]]))], cfg()).rows[0].r;
    expect(r.notes.some(n => n.includes('бычная розетка'))).toBe(false);
  });
});

describe('жила и клеммы', () => {
  it('советует уменьшить сечение, если кабель розеток толще 2,5 мм²', () => {
    const r = calcAll([socket('Розетки', 3000, 70)], cfg()).rows[0].r;
    expect(r.S as number).toBeGreaterThan(2.5);
    const tip = r.tips.find(t => t.startsWith('Клеммы'));
    expect(tip).toContain('до 2,5 мм²');
    expect(tipTopic(tip as string)).toBe('Жила и клеммы');
  });
  it('молчит при 2,5 мм² и у силовой группы', () => {
    expect(calcAll([socket('Розетки', 2000)], cfg()).rows[0].r.tips.some(t => t.startsWith('Клеммы'))).toBe(false);
    const p = calcAll([inKitchen(mkLine('Плита', 'power', 10, [['Электроплита', 7000, 1]]))], cfg()).rows[0].r;
    expect(p.S as number).toBeGreaterThan(2.5);
    expect(p.tips.some(t => t.startsWith('Клеммы'))).toBe(false);
  });
  it('предупреждает о жиле толще 25 мм² у автомата группы', () => {
    const r = calcAll([inKitchen(mkLine('Гараж', 'power', 200, [['Станок', 11000, 1]]))], cfg()).rows[0].r;
    expect(r.S).toBe(35);
    expect(r.tips.some(t => t.startsWith('Клеммы автомата'))).toBe(true);
  });
  it('подсказывает шину крупнее, если жила толще 16 мм²', () => {
    const a = calcAll([inKitchen(mkLine('Гараж', 'power', 110, [['Станок', 11000, 1]]))], cfg());
    expect(a.rows[0].r.S as number).toBeGreaterThan(16);
    expect(assembly(a).notes.some(n => n.includes('8×12'))).toBe(true);
    expect(assembly(calcAll([socket('Розетки', 2000)], cfg())).notes.some(n => n.includes('8×12'))).toBe(false);
  });
});

describe('ток гребёнки', () => {
  const big = () => calcAll([1, 2, 3].map(i => inKitchen(mkLine('Группа ' + i, 'power', 6, [['Нагреватель', 8000, 1]]))), cfg({ ko: 0.9 }));
  it('берёт 100 А, если автоматы под ней вместе больше 63 А и ввод это пропускает', () => {
    const a = big();
    expect(a.inIn as number).toBeGreaterThan(63);
    expect(combsOf(a).map(c => c.amps)).toEqual([100]);
    expect(buildSpec(a).some(i => i.name === 'Шина соединительная (гребёнка) 1P 100 А')).toBe(true);
  });
  it('ищется и оценивается как гребёнка на 100 А', () => {
    const item = { name: 'Шина соединительная (гребёнка) 1P 100 А', qty: '1 шт', note: '', n: 1, unit: 'шт' };
    expect(shopQuery(item)).toBe('Шина соединительная гребёнка 1P 100А');
    expect(refPrice(item.name) as number).toBeGreaterThan(refPrice('Шина соединительная (гребёнка) 1P') as number);
    const offers = [{ name: 'Шина соединительная PIN 1P 63А', price: 10 }, { name: 'Шина соединительная PIN 1P 100А', price: 20 }] as Parameters<typeof bestOffers>[1];
    expect(bestOffers(item, offers).map(o => o.price)).toEqual([20]);
  });
  it('остаётся на 63 А, если вводной автомат не больше 63 А', () => {
    const a = calcAll(sample().lines, sample().cfg);
    expect(a.inIn as number).toBeLessThanOrEqual(63);
    combsOf(a).forEach(c => expect(c.amps).toBe(63));
    expect(buildSpec(a).some(i => i.name.endsWith(' 100 А') && i.name.startsWith('Шина'))).toBe(false);
  });
});

describe('автомат с полюсом N рядом с однополюсными', () => {
  const lines = (): Line[] => [socket('Розетки 1', 1500), socket('Розетки 2', 1500), { ...socket('Розетки 3', 1500), dev: { poles: '1P+N' } }, socket('Розетки 4', 1500)];
  const a = calcAll(lines(), cfg());
  const asm = assembly(a);
  it('не ставится на общую гребёнку и питается перемычкой', () => {
    expect(combsOf(a).map(c => c.devs)).toEqual([['Г1', 'Г2']]);
    expect(asm.wires.filter(w => w.from === 'УЗО «Кухня»').map(w => w.to)).toEqual(['гребёнка Г1–Г2', 'Г3', 'Г4']);
    const uzo = a.devs.map((_, i) => i);
    expect(combRuns(a.devs, uzo).map(r => r.map(i => a.devs[i].sub))).toEqual([['Г1', 'Г2']]);
  });
  it('получает N с шины своего УЗО, а N группы идёт на сам автомат', () => {
    expect(asm.lines[2].n).toBe('на автомат Г3');
    expect(asm.lines[0].n).toBe('Шина N · Кухня');
    expect(asm.buses.find(b => b.name === 'Шина N · Кухня')?.terms).toContain('Г3');
    expect(asm.notes.some(n => n.includes('Г3') && n.includes('полюс'))).toBe(true);
    expect(asm.notes.some(n => n.includes('в двух рядах'))).toBe(false);
  });
  it('рисуется с выводом N на схеме и называется в шагах сборки', () => {
    const m = mounting(a)!;
    const d = m.devs.find(x => x.g === 'Г3');
    expect(d?.top.map(p => p.c)).toEqual(['L', 'N']);
    expect(m.wires.some(w => w.ref === 'Г3' && w.k === 'feed' && w.c === 'N')).toBe(true);
    const step = buildSteps(a)!.steps.find(s => s.title.startsWith('Г3'));
    expect(step?.lead).toContain('нижний зажим N автомата');
  });
  it('УЗДП с автоматом тоже не смешивается с однополюсными', () => {
    const b = calcAll([...lines().slice(0, 2), inKitchen(mkLine('Свет 1', 'light', 5, [['Лампа', 60, 2]])), inKitchen(mkLine('Свет 2', 'light', 5, [['Лампа', 60, 2]]))], cfg({ afdd: 'sock' }));
    expect(combsOf(b).map(c => c.devs)).toEqual([['Г3', 'Г4']]);
  });
});

describe('место в корпусе', () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => ({ ...mkLine('Группа ' + i, 'socket', 5, [['Чайник', 1000, 1]]), zone: 'Помещение ' + i }));
  it('сообщает, что аппараты не входят в самый большой корпус', () => {
    const a = calcAll(many(40), cfg());
    expect(a.fits).toBe(false);
    expect(checksOf(a).find(x => x.t.startsWith('Место в щитке'))?.k).toBe('info');
  });
  it('напоминает проверить уже стоящий корпус и молчит о новом', () => {
    const a = calcAll(many(3), cfg({ haveBox: 'on' }));
    const c = checksOf(a).find(x => x.t.startsWith('Место в щитке'));
    expect(c?.k).toBe('info');
    expect(c?.t).toContain(String(a.size));
    expect(checksOf(calcAll(many(3), cfg())).some(x => x.t.startsWith('Место в щитке'))).toBe(false);
  });
});
