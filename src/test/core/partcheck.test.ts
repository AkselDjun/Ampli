import { describe, expect, it } from 'vitest';
import { STD } from '../../core/norms';
import { oldAmp } from '../../core/oldwire';
import { newPart, normPart, type Part, type PartCable, type PartDev, type PartLine } from '../../core/partdata';
import { ampOf, breakerOf, checkInput, checkLine, checkPanel, checkPart, needsOf, panelAfter } from '../../core/partcheck';

const line = (o: Partial<PartLine> = {}, cable: PartCable = {}): PartLine => ({ id: 'a', name: 'Розетки кухни', type: 'socket', zone: 'Кухня', sure: 'yes', act: 'keep', apps: [], ...o, cable: { metal: 'cu', sec: 2.5, pe: 'yes', len: 12, ins: 20, zs: 0.8, ...cable } });
const dev = (o: Partial<PartDev> = {}): PartDev => ({ id: 'd', kind: 'mcb', act: 'keep', sure: 'yes', In: 16, curve: 'C', mod: 1, line: 'a', ...o });
const RCD = dev({ id: 'r', kind: 'rcd', In: 40, ma: 30, mod: 2, line: undefined, curve: undefined, lines: ['a'] });
const IN = dev({ id: 'i', kind: 'in', In: 40, mod: 2, line: undefined });
const part = (lines: PartLine[], devs: PartDev[], o: Partial<Part> = {}): Part => ({ ...newPart('room'), lines, devs, panel: { type: 'mod', box: 24, sure: 'yes' }, net: { ...newPart('room').net, sure: 'yes', alloc: 10, zs: 0.4, metal: 'cu', sec: 6 }, ...o });
const kettle = { name: 'Чайник', w: 2200, n: 1 };
const row = (p: Part, id: string) => checkLine(p, p.lines[0]).rows.find(r => r.id === id);

describe('старая линия: кабель и автомат', () => {
  it('токи совпадают с разделом «Старая проводка»', () => {
    for (const s of [1.5, 2.5, 4, 6]) expect(ampOf('cu', s)).toBe(oldAmp('cu', s));
    for (const s of [2.5, 4, 6]) expect(ampOf('al', s)).toBe(oldAmp('al', s));
  });

  it('алюминий 2,5 мм² держит 19 А: C16 проходит, C25 нет', () => {
    const at = (In: number) => row(part([line({}, { metal: 'al' })], [dev({ In }), RCD]), 'amp');
    expect(at(16)).toMatchObject({ k: 'ok' });
    expect(at(25)).toMatchObject({ k: 'bad', ref: 'ПУЭ, табл. 1.3.5' });
  });

  it('медь 1,5 мм² держит 18 А', () => {
    expect(row(part([line({ type: 'light' }, { sec: 1.5 })], [dev({ In: 16 }), RCD]), 'amp')?.k).toBe('ok');
    expect(row(part([line({ type: 'light' }, { sec: 1.5 })], [dev({ In: 20 }), RCD]), 'amp')?.k).toBe('bad');
  });

  it('сечение неизвестно: C10 выдержит любой кабель, C16 надо проверить, C100 не выдержит ни один', () => {
    const at = (In: number) => row(part([line({}, { metal: undefined, sec: undefined })], [dev({ In }), RCD]), 'amp');
    expect(at(10)?.k).toBe('ok');
    expect(at(16)).toMatchObject({ k: 'check', need: 'материал и сечение жилы' });
    expect(at(100)?.k).toBe('bad');
  });

  it('ответ «не знаю» не даёт записанному сечению стать фактом', () => {
    expect(row(part([line({ sure: 'no' })], [dev(), RCD]), 'amp')?.k).toBe('check');
  });

  it('со слов: ответ с пометкой «предположительно»', () => {
    expect(row(part([line({ sure: 'maybe' })], [dev(), RCD]), 'amp')).toMatchObject({ k: 'ok', maybe: true });
    expect(checkLine(part([line({ sure: 'maybe' })], [dev(), RCD]), line({ sure: 'maybe' })).maybe).toBe(true);
    expect(checkLine(part([line()], [dev(), RCD]), line()).maybe).toBe(false);
  });

  it('автомат неизвестен: нужно узнать номинал', () => {
    expect(row(part([line()], [RCD]), 'amp')).toMatchObject({ k: 'check', need: 'номинал автомата' });
  });
});

describe('старая линия: нагрузка', () => {
  it('старая и новая нагрузка складываются', () => {
    const p = (w: number) => part([line({ apps: [{ ...kettle, was: true }, { name: 'Печь', w, n: 1 }] })], [dev(), RCD]);
    expect(row(p(1000), 'load')?.k).toBe('ok');
    expect(row(p(2000), 'load')?.k).toBe('bad');
  });

  it('старая нагрузка неизвестна: добавку надо проверить, слишком большую добавку не спасёт ничто', () => {
    const p = (w: number) => part([line({ apps: [{ name: 'Печь', w, n: 1 }] })], [dev(), RCD]);
    expect(row(p(1000), 'load')).toMatchObject({ k: 'check', need: 'приборы, которые уже включены в линию' });
    expect(row(p(5000), 'load')?.k).toBe('bad');
  });

  it('ничего не добавили: неизвестную нагрузку ограничивает автомат', () => {
    expect(row(part([line()], [dev(), RCD]), 'load')?.k).toBe('ok');
  });
});

describe('старая линия: заземление и УЗО', () => {
  const bare = (o: Partial<PartLine>, devs: PartDev[]) => part([line(o, { pe: 'no' })], devs);

  it('без PE и без УЗО трогать линию нельзя, нетронутую рекомендуется переделать', () => {
    expect(row(bare({ apps: [kettle] }, [dev()]), 'pe')?.k).toBe('bad');
    expect(row(bare({}, [dev()]), 'pe')?.k).toBe('adv');
  });

  it('без PE, но с УЗО 30 мА: рекомендация трёхжильного кабеля', () => {
    expect(row(bare({ apps: [kettle] }, [dev(), RCD]), 'pe')?.k).toBe('adv');
    expect(row(bare({ apps: [kettle] }, [dev({ kind: 'rcbo', ma: 30, mod: 2 })]), 'pe')?.k).toBe('adv');
    expect(row(bare({ apps: [kettle] }, [dev(), { ...RCD, ma: 300 }]), 'pe')?.k).toBe('bad');
  });

  it('перемычка N и PE: нарушение всегда', () => {
    expect(row(part([line({}, { pe: 'jumper' })], [dev(), RCD]), 'pe')?.k).toBe('bad');
  });

  it('розетки без УЗО: тронутая линия нарушение, нетронутая рекомендация', () => {
    expect(row(part([line({ apps: [kettle] })], [dev()]), 'rcd')?.k).toBe('bad');
    expect(row(part([line()], [dev()]), 'rcd')?.k).toBe('adv');
  });

  it('свет без УЗО: по изменению № 1 к ТКП 339-2022 УЗО нужно и ему', () => {
    expect(row(part([line({ type: 'light', apps: [{ name: 'Люстра', w: 60, n: 1 }] })], [dev({ In: 10 })]), 'rcd')).toMatchObject({ k: 'bad', ref: 'ТКП 339-2022 с изм. № 1, п. 4.3.18.5' });
  });

  it('УЗО есть, но неизвестно, что под ним: проверить', () => {
    expect(row(part([line({ apps: [kettle] })], [dev(), { ...RCD, lines: undefined }]), 'rcd')).toMatchObject({ k: 'check', need: 'какие линии стоят под УЗО' });
  });

  it('заземление неизвестно у тронутой линии: проверить', () => {
    expect(row(part([line({ apps: [kettle] }, { pe: undefined })], [dev(), RCD]), 'pe')).toMatchObject({ k: 'check', need: 'наличие PE' });
  });
});

describe('старая линия: замеры', () => {
  const p = (cable: PartCable, touched = true, d = dev()) => part([line({ apps: [{ ...kettle, was: true }, ...(touched ? [{ name: 'Лампа', w: 10, n: 1 }] : [])] }, cable)], [d, RCD]);

  it('изоляция не меньше 0,5 МОм', () => {
    expect(row(p({ ins: 0.5 }), 'ins')?.k).toBe('ok');
    expect(row(p({ ins: 0.49 }), 'ins')?.k).toBe('bad');
    expect(row(p({ ins: undefined }), 'ins')?.k).toBe('check');
    expect(row(p({ ins: undefined }, false), 'ins')?.k).toBe('skip');
  });

  it('петля: C16 требует 160 А', () => {
    expect(row(p({ zs: 1.43 }), 'kz')?.k).toBe('ok');
    expect(row(p({ zs: 1.45 }), 'kz')?.k).toBe('bad');
  });

  it('без замера петли ответ по расчёту всегда предположительный', () => {
    expect(row(p({ zs: undefined }), 'kz')).toMatchObject({ k: 'ok', maybe: true });
    expect(row(p({ zs: undefined, len: undefined }), 'kz')?.k).toBe('check');
  });

  it('потеря напряжения считается по металлу жилы', () => {
    const at = (metal: 'cu' | 'al', len: number) => row(part([line({ apps: [{ name: 'Печь', w: 3000, n: 1 }, { name: 'Лампа', w: 1, n: 1, was: true }] }, { metal, len })], [dev(), RCD]), 'drop')?.k;
    expect(at('cu', 45)).toBe('ok');
    expect(at('al', 45)).toBe('bad');
  });

  it('следы нагрева и трещины: нарушение по осмотру', () => {
    expect(row(p({ bad: true }), 'state')).toMatchObject({ k: 'bad', practice: true });
  });

  it('алюминий тоньше 2,5 мм² трогать нельзя', () => {
    expect(row(p({ metal: 'al', sec: 2 }), 'al')?.k).toBe('bad');
    expect(row(p({ metal: 'al', sec: 2.5 }), 'al')?.k).toBe('adv');
  });
});

describe('новая линия и подбор автомата', () => {
  it('новая линия подбирается как в обычном проекте', () => {
    const p = part([line({ act: 'new', type: 'power', len: 8, apps: [{ name: 'Индукционная варочная панель', w: 7200, n: 1 }] })], [IN]);
    const c = checkLine(p, p.lines[0]);
    expect(c.r).toMatchObject({ In: 32, S: 4, rcbo: true });
    expect(breakerOf(p, p.lines[0])).toMatchObject({ In: 32, kind: 'rcbo', mod: 2, change: 'new' });
  });

  it('новая линия под общим УЗО получает автомат', () => {
    const p = part([line({ act: 'new', len: 8, apps: [kettle] })], [RCD]);
    expect(breakerOf(p, p.lines[0])).toMatchObject({ In: 16, kind: 'mcb', mod: 1 });
  });

  it('без длины или приборов новая линия не считается готовой', () => {
    const p = part([line({ act: 'new', len: undefined, apps: [kettle] })], [RCD]);
    expect(checkLine(p, p.lines[0])).toMatchObject({ state: 'check' });
    const q = part([line({ act: 'new', type: 'power', len: 5, apps: [] })], [RCD]);
    expect(checkLine(q, q.lines[0])).toMatchObject({ state: 'check' });
  });

  it('новый автомат на старый кабель берётся по худшему случаю', () => {
    const at = (cable: PartCable, o: Partial<PartLine> = {}) => {
      const p = part([line(o, cable)], [dev({ In: 25, act: 'swap' }), RCD]);
      return breakerOf(p, p.lines[0]).In;
    };
    expect(at({ metal: 'al' })).toBe(16);
    expect(at({ sec: 4 })).toBe(16);
    expect(at({ sec: 6 }, { type: 'power' })).toBe(40);
    expect(at({ metal: undefined, sec: undefined })).toBe(10);
    STD.forEach(In => expect(In).toBeGreaterThan(0));
  });
});

describe('щиток после работ', () => {
  it('снятое освобождает место, новое занимает', () => {
    const p = part([line({ act: 'off' }), line({ id: 'b', act: 'new', type: 'power', len: 8, apps: [{ name: 'Духовой шкаф', w: 3500, n: 1 }] })], [IN, dev(), RCD]);
    expect(panelAfter(p)).toMatchObject({ was: 5, used: 6, box: 24, free: 18 });
  });

  it('места не хватает, корпус неизвестен, корпус меняют', () => {
    const lines = [line({ act: 'new', len: 8, apps: [kettle] })];
    const at = (panel: Part['panel']) => checkPanel(part(lines, [IN], { panel })).find(r => r.id === 'mods');
    expect(at({ type: 'mod', box: 3, sure: 'yes' })?.k).toBe('bad');
    expect(at({ sure: 'no' })).toMatchObject({ k: 'check', need: 'сколько модулей в корпусе' });
    expect(at({ type: 'mod', box: 3, sure: 'yes', swap: true })?.k).toBe('ok');
    expect(panelAfter(part(lines, [IN], { panel: { sure: 'no', swap: true } })).box).toBe(12);
  });

  it('УЗО меньше автомата под ним', () => {
    const p = part([line()], [IN, dev({ In: 25 }), { ...RCD, In: 16 }]);
    expect(checkPanel(p).find(r => r.id === 'rcd:r')?.k).toBe('bad');
  });

  it('пробки: новую линию подключать некуда', () => {
    expect(checkPanel(part([line({ act: 'new', len: 4, apps: [kettle] })], [], { panel: { type: 'fuse', sure: 'yes' } })).find(r => r.id === 'type')?.k).toBe('bad');
  });
});

describe('ввод', () => {
  const hob = (o: Partial<Part> = {}, w = 7200, oldW?: number) => part([
    line({ id: 'n', act: 'new', type: 'power', len: 8, apps: [{ name: 'Индукционная варочная панель', w, n: 1 }] }),
    line(oldW ? { apps: [{ name: 'Старое', w: oldW, n: 1, was: true }] } : {})
  ], [IN, dev(), RCD], o);
  const at = (p: Part, id: string) => checkInput(p).find(r => r.id === id);

  it('известная нагрузка помещается в ввод', () => {
    expect(at(hob({}, 7200, 2000), 'in')?.k).toBe('ok');
  });

  it('неизвестная линия считается по автомату и меняет ответ', () => {
    const net = { ...hob().net, ko: 1 };
    expect(at(hob({ net }), 'in')).toMatchObject({ k: 'check', need: 'приборы на линиях: Розетки кухни' });
    expect(at(hob({ net }, 9900), 'in')?.k).toBe('bad');
  });

  it('вводной и выделенная мощность неизвестны', () => {
    const p = hob();
    expect(checkInput({ ...p, devs: p.devs.filter(d => d.kind !== 'in') }).find(r => r.id === 'in')).toMatchObject({ k: 'check', need: 'номинал вводного автомата' });
    expect(at({ ...p, net: { ...p.net, alloc: undefined } }, 'alloc')).toMatchObject({ k: 'check', need: 'выделенная мощность' });
  });

  it('кабель ввода не выдержит вводной', () => {
    const p = hob();
    expect(at({ ...p, net: { ...p.net, sec: 4 } }, 'incab')?.k).toBe('bad');
    expect(at(p, 'incab')?.k).toBe('ok');
    expect(at({ ...p, net: { ...p.net, sec: undefined } }, 'incab')?.k).toBe('check');
  });

  it('на трёх фазах неизвестное распределение даёт проверку', () => {
    const p = hob({}, 9000, 9000);
    expect(at({ ...p, net: { ...p.net, supply: 3, ko: 1 }, devs: p.devs.map(d => (d.kind === 'in' ? { ...d, In: 32 } : d)) }, 'in')).toMatchObject({ k: 'check', need: 'ток по фазам' });
  });
});

describe('итог проекта', () => {
  it('пустой проект не говорит «хватает»', () => {
    expect(checkPart(newPart('room')).state).toBe('empty');
  });

  it('список того, что узнать, без повторов', () => {
    const p = normPart({ scen: 'room', lines: [{ id: 'a', name: 'Кухня', apps: [kettle] }, { id: 'b', name: 'Зал', apps: [kettle] }] }) as Part;
    const need = needsOf(p);
    expect(need.length).toBeGreaterThan(0);
    expect(new Set(need.map(n => n.text)).size).toBe(need.length);
    expect(need.find(n => n.text === 'наличие PE')?.where).toEqual(['Кухня', 'Зал']);
    expect(checkPart(p).state).toBe('check');
  });
});
