import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { buildSpec } from '../../core/spec';
import { defaultCfg, mkLine } from '../../core/templates';
import { IZ, SECTIONS } from '../../core/norms';
import type { Cfg, DevSet, Line } from '../../core/types';

const cfg = (o: Partial<Cfg> = {}): Cfg => ({ ...defaultCfg(), ...o });
const sock = (dev?: DevSet, w = 2000, len = 10): Line => ({ ...mkLine('Розетки кухни', 'socket', len, [['Чайник', w, 1]]), zone: 'Кухня', ...(dev ? { dev } : {}) });
const wash = (dev?: DevSet): Line => ({ ...mkLine('Стиральная машина', 'power', 8, [['Стиральная машина', 2200, 1]]), zone: 'Кухня', ...(dev ? { dev } : {}) });
const one = (l: Line, c: Partial<Cfg> = {}) => calcAll([l], cfg(c)).rows[0].r;

describe('кривая автомата, заданная вами', () => {
  it('кривая B: ток мгновенного расцепления 5 × In по ГОСТ IEC 60898-1', () => {
    const r = one(sock({ curve: 'B' }));
    expect(r.curve).toBe('B');
    expect(r.ikNeed).toBe(5 * (r.In as number));
  });

  it('кривая D: 20 × In, и автомат должен отключить КЗ за 0,4 с по ТКП 339-2022', () => {
    const r = one(sock({ curve: 'D' }, 2000, 40));
    expect(r.ikNeed).toBe(20 * (r.In as number));
    expect(r.ik >= r.ikNeed || r.status === 'bad').toBe(true);
  });

  it('ставит кривую в название аппарата на щитке', () => {
    const a = calcAll([sock({ curve: 'B' })], cfg({ prot: 'rcbo' }));
    expect(a.devs.find(d => d.lid)?.label).toBe('B16');
  });
});

describe('номинал автомата, заданный вами', () => {
  it('номинал меньше тока группы: нарушение, Iрасч ≤ In', () => {
    const r = one(sock({ In: 10 }, 3000));
    expect(r.In).toBe(10);
    expect(r.status).toBe('bad');
    expect(r.notes.join(' ')).toContain('меньше тока группы');
  });

  it('больший номинал увеличивает сечение: допустимый ток кабеля не меньше In', () => {
    const r = one({ ...mkLine('Плита', 'power', 10, [['Плита', 3000, 1]]), dev: { In: 32 } });
    expect(r.In).toBe(32);
    const k = SECTIONS.indexOf(r.S as number);
    expect(IZ.wall[1][k] * 0.9).toBeGreaterThanOrEqual(32);
  });
});

describe('полюса и отключающая способность', () => {
  it('1P+N занимает два модуля', () => {
    const a = calcAll([sock({ poles: '1P+N' })], cfg({ prot: 'rcd' }));
    expect(a.rows[0].r.poles).toBe('1P+N');
    expect(a.rows[0].r.mod).toBe(2);
    expect(a.devs.find(d => d.lid)?.mod).toBe(2);
  });

  it('полюса не по числу фаз группы не применяются', () => {
    expect(one(sock({ poles: '4P' })).poles).not.toBe('4P');
  });

  it('отключающая способность меньше тока КЗ у щитка: нарушение', () => {
    const r = one(sock({ icu: 4.5 }), { zs: 0.05 });
    expect(r.status).toBe('bad');
    expect(r.notes.join(' ')).toContain('Отключающая способность 4,5 кА');
    expect(one(sock({ icu: 6 }), { zs: 0.05 }).notes.join(' ')).not.toContain('Отключающая способность');
  });
});

describe('тип дифавтомата и УЗО, заданный вами', () => {
  it('тип AC на группе с электроникой: замечание, по умолчанию тип A', () => {
    expect(one(wash(), { prot: 'rcbo' }).rcdT).toBe('A');
    const r = one(wash({ rt: 'AC' }), { prot: 'rcbo' });
    expect(r.rcdT).toBe('AC');
    expect(r.status).not.toBe('ok');
    expect(r.notes.join(' ')).toContain('тип AC');
    expect(one(wash({ rt: 'B' }), { prot: 'rcbo' }).rcdT).toBe('B');
  });

  it('УЗО помещения берёт тип, номинал и производителя из настроек помещения', () => {
    const a = calcAll([sock(), wash()], cfg({ prot: 'rcd', uzoSet: { Кухня: { rt: 'F', In: 63, brand: 'IEK' } } }));
    expect(a.uzos[0].rt).toBe('F');
    expect(a.uzos[0].In).toBe(63);
    expect(a.uzos[0].brand).toBe('IEK');
    expect(a.rows.every(x => x.r.rcdT === 'F')).toBe(true);
  });

  it('номинал УЗО меньше автомата под ним: нарушение у групп помещения', () => {
    const a = calcAll([sock(), wash()], cfg({ prot: 'rcd', uzoSet: { Кухня: { In: 16 } } }));
    expect(a.uzos[0].In).toBe(16);
    expect(a.rows.every(x => x.r.status === 'bad')).toBe(true);
    expect(a.rows[0].r.notes.join(' ')).toContain('УЗО «Кухня» 16 А');
  });

  it('селективное УЗО 30 мА на помещение: замечание, время отключения 0,5 с только свыше 30 мА', () => {
    const a = calcAll([sock()], cfg({ prot: 'rcd', uzoSet: { Кухня: { sel: true } } }));
    expect(a.uzos[0].sel).toBe(true);
    expect(a.rows[0].r.status).not.toBe('ok');
    expect(a.rows[0].r.notes.join(' ')).toContain('Селективное УЗО');
  });

  it('УЗО типа AC в помещении с электроникой: замечание', () => {
    const a = calcAll([sock(), wash()], cfg({ prot: 'rcd', uzoSet: { Кухня: { rt: 'AC' } } }));
    expect(a.rows[1].r.notes.join(' ')).toContain('тип AC');
  });
});

describe('спецификация', () => {
  it('пишет полюса, кривую, тип, отключающую способность и производителя', () => {
    const a = calcAll([sock({ curve: 'B', poles: '1P+N', icu: 6, brand: 'ABB' }), wash()], cfg({ prot: 'rcd', uzoSet: { Кухня: { rt: 'F', sel: true, brand: 'IEK' } } }));
    const names = buildSpec(a).map(s => s.name).join('\n');
    expect(names).toContain('Автомат 1P+N B16, 6 кА, ABB');
    expect(names).toContain('тип F, S, IEK');
  });
});
