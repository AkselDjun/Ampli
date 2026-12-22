import { describe, expect, it } from 'vitest';
import { appW, calcAll, calcLine, cfgN } from '../../core/calc';
import { defaultCfg, mkLine } from '../../core/templates';
import { buildSpec } from '../../core/spec';
import { assembly } from '../../core/assembly';
import { canSplit, fixFor, splitApps } from '../../core/fixes';
import { passportRows } from '../../core/passport';
import { houseChecks, pickSip, SIP_DROP_MAX, SIP_S } from '../../core/house';
import { assumptions } from '../../core/assumptions';
import type { Cfg, Line } from '../../core/types';

const cfg = (o: Partial<Cfg> = {}): Cfg => ({ ...defaultCfg(), ...o });
const house = (o: Partial<Cfg> = {}): Cfg => cfg({ prot: 'rcbo', obj: 'house', spd: 'on', sip: 20, rz: 12, zs: 0.8, ...o });

describe('short circuit when the supply loop alone is too high', () => {
  const c = cfgN(cfg({ zs: 0.8 }));
  const stove = (w: number) => mkLine('Плита', 'power', 10, [['Электроплита', w, 1]]);

  it('keeps the section by current and voltage drop instead of growing it to 35 mm²', () => {
    const r = calcLine(stove(7000), c);
    expect(r.In).toBe(32);
    expect(r.S).toBe(calcLine(stove(7000), cfgN(cfg({ zs: 0.05 }))).S);
    expect(r.S).toBeLessThan(10);
    expect(r.status).toBe('bad');
    expect(r.notes.join(' ')).toContain('Петля сети 0,80 Ом');
    expect(r.notes.join(' ')).not.toContain('Сократите линию');
  });

  it('asks to measure the loop and keep the RCD instead of shortening the line', () => {
    const l = stove(9000);
    const r = calcLine(l, c);
    const note = r.notes.find(n => n.startsWith('Петля сети'))!;
    expect(note).toMatch(/замерьте петлю/i);
    expect(note).toMatch(/УЗО/);
    expect(note).toMatch(/кривой B|меньший номинал/);
    const fix = fixFor(l, r, c)!;
    expect(fix.text).toMatch(/петл/i);
    expect(fix.act).toBeNull();
  });

  it('does not put a 35 mm² cable into the spec', () => {
    const spec = buildSpec(calcAll([stove(9000)], cfg({ zs: 0.8 })));
    expect(spec.some(i => /3×35/.test(i.name))).toBe(false);
  });

  it('still grows the section when a thicker cable does help', () => {
    const r = calcLine(mkLine('x', 'socket', 60, [['Чайник', 2000, 1]]), c);
    expect(r.S).toBe(6);
    expect(r.notes.some(n => n.startsWith('Петля сети'))).toBe(false);
  });
});

describe('private house voltage drop from the pole', () => {
  it('takes the thickest SIP and keeps the drop honest when nothing fits 2 %', () => {
    const s = pickSip(cfgN(house({ sip: 60 })), 60, 63, 60);
    expect(s.S).toBe(SIP_S[SIP_S.length - 1]);
    expect(s.drop).toBeGreaterThan(SIP_DROP_MAX);
    expect(pickSip(cfgN(house()), 150, 160, 400).S).toBe(50);
  });

  it('warns a group when SIP and group drop together exceed the group limit', () => {
    const lines = [mkLine('Бойлер', 'power', 40, [['Водонагреватель', 3000, 1]]), mkLine('Плита', 'power', 10, [['Электроплита', 9000, 1]])];
    const a = calcAll(lines, house({ sip: 120 }));
    const sip = a.house!.sip.drop;
    expect(sip).toBeGreaterThan(SIP_DROP_MAX);
    const boiler = a.rows[0].r;
    expect(boiler.drop + sip).toBeGreaterThan(boiler.limit);
    const note = boiler.notes.find(n => n.startsWith('От опоры'))!;
    expect(note).toContain('СН 4.04.01-2019, п. 9.14');
    expect(boiler.status).not.toBe('ok');
  });

  it('leaves groups alone when the whole path fits', () => {
    const a = calcAll([mkLine('Свет', 'light', 10, [['Лампа', 200, 1]])], house());
    expect(a.rows[0].r.notes.some(n => n.startsWith('От опоры'))).toBe(false);
  });

  it('names the house drop budget as an assumption', () => {
    const list = assumptions(cfgN(house()));
    expect(list.some(x => x.name === 'Потеря напряжения от опоры' && x.basis === 'practice')).toBe(true);
    expect(assumptions(cfgN(cfg())).some(x => x.name === 'Потеря напряжения от опоры')).toBe(false);
  });

  it('checks SIP even when the input current is above the largest input breaker', () => {
    const big = Array.from({ length: 4 }, (_, i) => mkLine('П' + i, 'power', 5, [['Обогреватель', 13000, 1]]));
    const a = calcAll(big, house({ ko: 1 }));
    expect(a.inIn).toBeNull();
    const list = houseChecks(a);
    expect(list[0].k).toBe('bad');
    expect(list[0].t).toMatch(/^Ввод СИП не подобран/);
  });

  it('treats 0 Ω repeated grounding as a suspicious reading', () => {
    const list = houseChecks(calcAll([mkLine('Свет', 'light', 10, [['Лампа', 200, 1]])], house({ rz: '0' })));
    const g = list.find(x => x.t.startsWith('Повторное заземление'))!;
    expect(g.k).toBe('warn');
    expect(g.t).toContain('0 Ом');
  });
});

describe('EV charger count', () => {
  const c = cfgN(cfg());
  it('asks for a group per station when n is above one', () => {
    const r = calcLine(mkLine('x', 'power', 10, [['Зарядка электромобиля', 3700, 2]]), c);
    expect(r.notes.join(' ')).toContain('отдельной группой');
  });
  it('compares one station, not the sum, with 7.4 kW', () => {
    const r = calcLine(mkLine('x', 'power', 10, [['Зарядка электромобиля', 4000, 2]]), c);
    expect(r.notes.join(' ')).not.toContain('мощнее 7,4');
    expect(r.notes.join(' ')).toContain('отдельной группой');
  });
});

describe('one appliance power everywhere', () => {
  it('counts metres and drops zero count appliances in the passport', () => {
    const led = mkLine('Свет', 'light', 10, [['LED-лента', 14, 1]]);
    led.apps[0].m = 10;
    const z = mkLine('Розетки', 'socket', 10, [['Чайник', 2000, 1], ['Утюг', 2200, 0]]);
    const p = passportRows(calcAll([led, z], cfg()));
    expect(p[0].totalW).toBe(140);
    expect(p[1].totalW).toBe(2000);
    expect(p[1].together).toBeNull();
    expect(p[1].heavy.map(h => h.name)).toEqual(['Чайник']);
  });
  it('moves the most powerful appliance counting metres', () => {
    const l = mkLine('x', 'light', 10, [['LED-лента', 14, 1], ['Люстра', 180, 1]]);
    l.apps[0].m = 30;
    expect(splitApps(l, 'largest')!.move.map(a => a.name)).toEqual(['LED-лента']);
    expect(appW(l.apps[0])).toBe(420);
    const zero = mkLine('x', 'light', 10, [['LED-лента', 14, 1], ['Люстра', 180, 1]]);
    zero.apps[0].m = 0;
    expect(canSplit(zero)).toBe(false);
  });
});

describe('combs in the spec come from the assembly sheet', () => {
  const combs = (a: ReturnType<typeof calcAll>) => {
    const m = new Map<string, number>();
    assembly(a).rails.forEach(r => r.combs.forEach(cb => m.set(cb.poles, (m.get(cb.poles) ?? 0) + 1)));
    return m;
  };
  const specCombs = (a: ReturnType<typeof calcAll>) => {
    const m = new Map<string, number>();
    buildSpec(a).filter(i => i.name.startsWith('Шина соединительная (гребёнка) ')).forEach(i => m.set(i.name.slice(-2), i.n ?? 0));
    return m;
  };
  it('uses 3P under a four pole RCD of single phase groups', () => {
    const lines: Line[] = (['L1', 'L2', 'L3'] as const).map((p, i) => ({ ...mkLine('a' + i, 'socket', 10, [['Чайник', 2000, 1]], p), zone: 'Кухня' }));
    const a = calcAll(lines, cfg({ supply: 3, prot: 'rcd' }));
    expect(specCombs(a)).toEqual(new Map([['3P', 1]]));
    expect(specCombs(a)).toEqual(combs(a));
  });
  it('counts one comb per rail when one RCD spans two rails', () => {
    const lines: Line[] = Array.from({ length: 14 }, (_, i) => ({ ...mkLine('g' + i, 'socket', 10, [['Чайник', 1000, 1]]), zone: 'Комната' }));
    const a = calcAll(lines, cfg({ prot: 'rcd' }));
    expect(specCombs(a).get('1P')).toBe(2);
    expect(specCombs(a)).toEqual(combs(a));
    const item = buildSpec(a).find(i => i.name === 'Шина соединительная (гребёнка) 1P')!;
    expect(item.note).toContain('ряд 2');
  });
});

describe('slow RCD fix', () => {
  it('suggests replacing the device, not splitting the line', () => {
    const c = cfgN(cfg());
    const l = { ...mkLine('x', 'socket', 10, [['Чайник', 1000, 1], ['Утюг', 1000, 1]]), meas: { rcd: 450 } };
    const fix = fixFor(l, calcLine(l, c), c)!;
    expect(fix.text).toMatch(/Замените УЗО/);
    expect(fix.text).toMatch(/повторите замер/);
    expect(fix.act).toBeNull();
  });
});

describe('small calculation honesty', () => {
  it('tells when the breaker margin does not fit into 63 A', () => {
    const r = calcLine(mkLine('x', 'power', 5, [['Электроплита', 13000, 1]]), cfgN(cfg({ margin: 1.25 })));
    expect(r.In).toBe(63);
    expect(r.tips.join(' ')).toContain('Запас по автомату ×1,25 не помещается');
  });

  it('names the clause behind the long line relaxation of the drop limit', () => {
    const x = assumptions(cfgN(cfg())).find(a => a.name === 'Потеря напряжения на линиях длиннее 100 м')!;
    expect(x.basis).toBe('norm');
    expect(x.source).toContain('п. 9.14');
    expect(x.value).toContain('0,005 %');
  });

  it('writes honestly in the spec when devices do not fit into one box', () => {
    const lines = Array.from({ length: 70 }, (_, i) => mkLine('g' + i, 'light', 5, [['Светильник', 60, 1]]));
    const a = calcAll(lines, cfg({ prot: 'rcbo' }));
    expect(a.fits).toBe(false);
    const box = buildSpec(a)[0];
    expect(box.note).not.toContain('с запасом 20 % свободных модулей');
    expect(box.note).toMatch(/не помещаются/);
    expect(box.n).toBeGreaterThanOrEqual(2);
  });

  it('shows a tip when cos φ is out of range', () => {
    const l = mkLine('x', 'power', 10, [['Кондиционер', 2500, 1]]);
    l.apps[0].cos = 0.2;
    const r = calcLine(l, cfgN(cfg()));
    expect(r.cos).toBe(0.8);
    expect(r.tips.join(' ')).toContain('cos φ 0,2');
    const z = mkLine('x', 'power', 10, [['Кондиционер', 2500, 1]]);
    z.apps[0].cos = 0;
    expect(calcLine(z, cfgN(cfg())).tips.join(' ')).not.toContain('cos φ 0');
  });

  it('treats a socket group marked as three phase as a single phase group', () => {
    const lines: Line[] = [
      { ...mkLine('a', 'socket', 10, [['Чайник', 2000, 1]], '3'), zone: 'К' },
      { ...mkLine('b', 'socket', 10, [['Чайник', 2000, 1]], 'L1'), zone: 'К' }
    ];
    const a = calcAll(lines, cfg({ supply: 3 }));
    expect(a.uzos[0].four).toBe(false);
    expect(a.devs.filter(d => d.lid).map(d => d.ph)).toEqual(['L1', 'L1']);
  });
});
