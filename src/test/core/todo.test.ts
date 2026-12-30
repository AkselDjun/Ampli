import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { defaultCfg, mkLine } from '../../core/templates';
import { pulse, todoList } from '../../core/todo';
import { sample } from '../demo';

const over = () => calcAll([mkLine('Плита', 'power', 5, [['x', 3500, 1]]), mkLine('Розетки', 'socket', 90, [['Обогреватель', 3000, 1]])], { ...defaultCfg(), alloc: 15 });

describe('todoList', () => {
  it('ставит нарушения раньше замечаний и советов', () => {
    const list = todoList(over());
    expect(list.length).toBeGreaterThan(0);
    const order = { bad: 0, warn: 1, tip: 2 };
    list.forEach((x, i) => { if (i) expect(order[x.k]).toBeGreaterThanOrEqual(order[list[i - 1].k]); });
  });

  it('называет группу двузначным номером и даёт её id', () => {
    const a = over();
    const g = todoList(a).find(x => x.k !== 'tip' && x.groups.length === 1 && /^\d\d · /.test(x.title));
    expect(g).toBeDefined();
    expect(a.rows.some(r => r.l.id === g?.groups[0])).toBe(true);
    expect(g?.text).not.toMatch(/\(.*\)\.?$/);
  });

  it('пустой проект ничего не просит', () => {
    expect(todoList(calcAll([], defaultCfg()))).toEqual([]);
  });

  it('собирает советы по темам с группами и пояснением', () => {
    const a = calcAll([mkLine('Стиральная', 'socket', 8, [['Стиральная машина', 2000, 1]])], defaultCfg());
    const tips = todoList(a).filter(x => x.k === 'tip');
    const t = tips.find(x => x.title === 'УЗО типа A для электроники');
    expect(t?.groups).toEqual([a.rows[0].l.id]);
    expect(t?.text.length).toBeGreaterThan(10);
  });

  it('предлагает действие для замечания по щитку', () => {
    const a = calcAll([mkLine('Плита', 'power', 5, [['x', 14000, 1]])], { ...defaultCfg(), alloc: 15 });
    const fix = todoList(a).find(x => x.fix);
    expect(fix?.title).toBe('Щиток');
    expect(fix?.fix).toBe('phase3');
  });

  it('у примера квартиры нет нарушений, но есть советы', () => {
    const p = sample();
    const list = todoList(calcAll(p.lines, p.cfg));
    expect(list.filter(x => x.k === 'bad')).toEqual([]);
    expect(list.some(x => x.title === 'Загрузка автомата выше 90 %')).toBe(true);
  });

  it('советы по группам идут раньше советов по УЗО помещения, пояснение в одно предложение', () => {
    const p = sample();
    const tips = todoList(calcAll(p.lines, p.cfg)).filter(x => x.k === 'tip');
    const room = tips.findIndex(x => x.title.startsWith('Утечка на УЗО'));
    expect(room).toBeGreaterThan(0);
    expect(tips.slice(room).every(x => x.title.startsWith('Утечка на УЗО'))).toBe(true);
    tips.forEach(x => expect(x.text).not.toMatch(/\.\s+[А-ЯЁ]/));
  });
});

describe('pulse', () => {
  it('считает долю выделенной мощности, запас и загрузку ввода', () => {
    const p = sample();
    const a = calcAll(p.lines, p.cfg);
    const s = pulse(a);
    expect(s.pct).toBeCloseTo(a.P / (a.c.alloc * 1000) * 100, 5);
    expect(s.spare).toBeCloseTo(a.c.alloc - a.P / 1000, 5);
    expect(s.inPct).toBeCloseTo(a.Itot / (a.inIn as number) * 100, 5);
    expect(s.bad).toBe(0);
    expect(s.tips).toBeGreaterThan(0);
  });

  it('запас уходит в минус, когда мощность больше выделенной', () => {
    const a = calcAll([mkLine('Плита', 'power', 5, [['x', 9000, 1]])], { ...defaultCfg(), alloc: 5 });
    expect(pulse(a).spare).toBeLessThan(0);
    expect(pulse(a).bad).toBeGreaterThan(0);
  });

  it('без вводного автомата загрузка ввода нулевая', () => {
    expect(pulse(calcAll([], defaultCfg())).inPct).toBe(0);
  });
});
