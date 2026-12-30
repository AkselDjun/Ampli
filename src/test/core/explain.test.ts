import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { clientNotes } from '../../core/explain';
import { contentFor, defaultCfg, mkLine } from '../../core/templates';
import type { Cfg, Line } from '../../core/types';
import { sample } from '../demo';

const notes = (ls: Line[], cfg: Partial<Cfg> = {}, skip?: Set<string>) => clientNotes(calcAll(ls, { ...defaultCfg(), ...cfg }), skip);
const text = (ns: ReturnType<typeof notes>, id: string): string => ns.find(x => x.id === id)?.text ?? '';
const kettle = (o: Partial<Line> = {}): Line => ({ ...mkLine('Розетки', 'socket', 10, [['Чайник', 2000, 1]]), ...o });

describe('пояснения заказчику', () => {
  it('без приборов пояснять нечего', () => {
    expect(notes([mkLine('Пусто', 'socket', 10, [])])).toEqual([]);
  });

  it('число УЗО и дифавтоматов взято из щитка примера', () => {
    const s = sample();
    const a = calcAll(s.lines, s.cfg);
    const own = a.rows.filter(x => !x.r.empty && x.r.In && x.r.rcbo).length;
    expect(a.uzos.length).toBe(3);
    expect(own).toBe(2);
    expect(text(clientNotes(a), 'rcd')).toContain('В щитке 3 УЗО и 2 дифавтомата.');
  });

  it('10 мА упомянуты, только если они есть в щитке', () => {
    expect(text(notes([kettle({ wet: true, zone: 'Ванная' }), kettle({ zone: 'Кухня' })]), 'rcd')).toContain('10 мА');
    expect(text(notes([kettle()]), 'rcd')).not.toContain('10 мА');
  });

  it('число линий и наибольшая потеря напряжения взяты из расчёта', () => {
    const ls = [kettle(), kettle(), kettle()];
    const ns = notes(ls);
    expect(text(ns, 'lines')).toContain('В проекте 3 отдельные линии');
    expect(text(ns, 'cable')).toMatch(/Наибольшая потеря напряжения \d,\d %/);
  });

  it('при нарушении в группе о кабеле ничего не обещает', () => {
    expect(notes([kettle()], { zs: 3 }).some(x => x.id === 'cable')).toBe(false);
  });

  it('отдельная линия водонагревателя названа, общая с другими приборами нет', () => {
    expect(text(notes([mkLine('Бойлер', 'power', 8, [['Водонагреватель', 2000, 1]])]), 'heat')).toContain('Водонагреватель');
    expect(notes([mkLine('Ванная', 'power', 8, [['Водонагреватель', 2000, 1], ['Фен', 1500, 1]])]).some(x => x.id === 'heat')).toBe(false);
  });

  it('реле напряжения, УЗИП и УЗДП поясняются, только если они в щитке, и названы выбором заказчика', () => {
    const ids = (c: Partial<Cfg>, skip?: Set<string>) => notes([kettle()], c, skip).map(x => x.id);
    expect(ids({ vr: 'off', spd: 'off', afdd: 'off' })).not.toEqual(expect.arrayContaining(['vr']));
    expect(ids({ vr: 'on', spd: 'on', afdd: 'sock' })).toEqual(expect.arrayContaining(['vr', 'spd', 'afdd']));
    expect(text(notes([kettle()], { afdd: 'sock' }), 'afdd')).toContain('по желанию');
  });

  it('позиция, которую заказчик убрал из сметы, не поясняется', () => {
    const a = calcAll([kettle()], { ...defaultCfg(), vr: 'on' });
    const name = a.devs.length ? clientNotes(a).find(x => x.id === 'vr')?.item as string : '';
    expect(name).toMatch(/Реле/);
    expect(clientNotes(a, new Set([name])).some(x => x.id === 'vr')).toBe(false);
  });

  it('в доме поясняет заземление', () => {
    const t = contentFor('house', true);
    expect(clientNotes(calcAll(t.lines, t.cfg)).map(x => x.id)).toContain('ground');
  });
});
