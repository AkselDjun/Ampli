import { describe, expect, it } from 'vitest';
import { newPart, normPart, type Part, type PartCable, type PartDev, type PartLine } from '../../core/partdata';
import { breakerOf, checkPart, checkPanel, lenOf, panelAfter } from '../../core/partcheck';
import { partHints, fixAll } from '../../core/parthints';
import { applyTier, compareTiers, untier } from '../../core/partoptions';
import { partSpec, partWorks, partMiss, partTotal } from '../../core/partcost';
import { addPoint, setActs } from '../../core/partedit';
import { priceBook } from '../../core/refprices';

const line = (o: Partial<PartLine> = {}, cable: PartCable = {}): PartLine => ({ id: 'a', name: 'Розетки', type: 'socket', zone: 'Кухня', sure: 'yes', act: 'keep', apps: [], ...o, cable: { metal: 'cu', sec: 2.5, pe: 'yes', len: 12, ins: 20, zs: 0.8, ...cable } });
const dev = (o: Partial<PartDev> = {}): PartDev => ({ id: 'd', kind: 'mcb', act: 'keep', sure: 'yes', In: 16, curve: 'C', mod: 1, line: 'a', ...o });
const IN = dev({ id: 'i', kind: 'in', In: 40, mod: 2, line: undefined });
const RCD = dev({ id: 'r', kind: 'rcd', In: 40, ma: 30, mod: 2, line: undefined, curve: undefined, lines: ['a'] });
const kettle = { name: 'Чайник', w: 2200, n: 1 };
const part = (lines: PartLine[], devs: PartDev[], o: Partial<Part> = {}): Part => ({ ...newPart('room'), rooms: [{ id: 'k', name: 'Кухня', on: true }], lines, devs, panel: { type: 'mod', box: 24, sure: 'yes' }, net: { ...newPart('room').net, sure: 'yes', alloc: 10, zs: 0.4, metal: 'cu', sec: 10 }, ...o });
const bad = (p: Part) => partHints(p).filter(h => h.k === 'bad');
const run = (p: Part, id: string): Part => {
  const h = partHints(p).find(x => x.id === id);
  if (!h?.fix) throw new Error('нет исправления ' + id + ': ' + partHints(p).map(x => x.id).join(', '));
  return h.fix.run(p);
};

describe('подсказки с исправлением', () => {
  it('автомат велик для кабеля: ставит наибольший, который кабель держит', () => {
    const p = part([line({ apps: [kettle] }, { metal: 'al' })], [IN, dev({ In: 25 }), RCD]);
    const h = partHints(p).find(x => x.id === 'a:amp');
    expect(h).toMatchObject({ k: 'bad', line: 'a', ref: 'ПУЭ, табл. 1.3.5', fix: { label: 'Поставить C16' } });
    const q = run(p, 'a:amp');
    expect(breakerOf(q, q.lines[0])).toMatchObject({ In: 16, change: 'swap' });
    expect(partHints(q).some(x => x.id === 'a:amp')).toBe(false);
  });

  it('нет ни PE, ни УЗО: предлагает дифавтомат и не поднимает номинал', () => {
    const p = part([line({ apps: [kettle] }, { pe: 'no' })], [IN, dev({ In: 10 })]);
    const h = partHints(p).find(x => x.id === 'a:pe');
    expect(h?.fix?.label).toBe('Поставить дифавтомат C10');
    const q = run(p, 'a:pe');
    expect(breakerOf(q, q.lines[0])).toMatchObject({ kind: 'rcbo', In: 10 });
  });

  it('перемычка N и PE: линию меняют, длина берётся от старой', () => {
    const p = part([line({ apps: [kettle] }, { pe: 'jumper' })], [IN, dev(), RCD]);
    const q = run(p, 'a:pe');
    expect(q.lines[0].act).toBe('swap');
    expect(lenOf(q.lines[0])).toBe(12);
  });

  it('водонагреватель на старой линии уходит на свою', () => {
    const p = part([line({ apps: [{ name: 'Водонагреватель', w: 2000, n: 1 }] })], [IN, dev(), RCD]);
    const q = run(p, 'a:own');
    expect(q.lines).toHaveLength(2);
    expect(q.lines[0].apps).toEqual([]);
    expect(q.lines[1]).toMatchObject({ act: 'new', type: 'power', name: 'Водонагреватель', zone: 'Кухня' });
    expect(q.lines[1].apps[0].w).toBe(2000);
  });

  it('большая петля по замеру: сначала кривая B, номинал прежний', () => {
    const p = part([line({ apps: [kettle] }, { zs: 1.8 })], [IN, dev({ In: 16 }), RCD]);
    expect(bad(p).map(x => x.id)).toContain('a:kz');
    const q = run(p, 'a:kz');
    expect(breakerOf(q, q.lines[0])).toMatchObject({ In: 16, curve: 'B' });
    expect(partHints(q).some(x => x.id === 'a:kz')).toBe(false);
  });

  it('не хватает места: предлагает корпус с запасом', () => {
    const p = part([line({ apps: [kettle], act: 'swap', len: 12 })], [IN, dev(), RCD], { panel: { type: 'mod', box: 4, sure: 'yes' } });
    const h = partHints(p).find(x => x.id === 'panel:mods');
    expect(h?.fix?.label).toBe('Заменить на 12 модулей');
    expect(panelAfter(run(p, 'panel:mods')).box).toBe(12);
  });

  it('УЗО меньше автомата под ним: меняет УЗО', () => {
    const p = part([line({ apps: [kettle] })], [IN, dev({ In: 25 }), { ...RCD, In: 16 }]);
    const q = run(p, 'panel:rcd:r');
    expect(checkPanel(q).some(r => r.id === 'rcd:r')).toBe(false);
  });

  it('когда не хватает самого ввода, кнопки нет, есть только причина', () => {
    const p = part([line({ act: 'new', type: 'power', len: 10, apps: [{ name: 'Котёл', w: 30000, n: 1 }] })], [dev({ ...IN, In: 25 })]);
    const h = partHints(p).find(x => x.id === 'input:in');
    expect(h).toBeDefined();
    expect(h?.fix).toBeUndefined();
  });

  it('«Исправить всё» убирает всё исправимое и не зацикливается', () => {
    const p = part([
      line({ apps: [kettle] }, { metal: 'al', pe: 'no' }),
      line({ id: 'b', name: 'Свет', type: 'light', apps: [{ name: 'Светильник', w: 100, n: 1 }] }, { sec: 1.5, ins: 0.2 })
    ], [IN, dev({ In: 25 }), dev({ id: 'e', In: 20, line: 'b' })]);
    expect(bad(p).length).toBeGreaterThan(1);
    const q = fixAll(p);
    expect(bad(q).filter(h => h.fix)).toEqual([]);
    expect(fixAll(q)).toBe(q);
  });
});

describe('три варианта', () => {
  const kitchen = part([
    line({ apps: [{ ...kettle, was: true }] }, { metal: 'al', pe: 'no' }),
    line({ id: 'b', name: 'Комната', zone: 'Комната' }, { metal: 'al', pe: 'no' })
  ], [IN, dev({ In: 25 }), dev({ id: 'e', In: 16, line: 'b' })]);
  const touched = setActs(addPoint(kitchen, { zone: 'Кухня', k: 's', line: 'a' }), { points: [] }, 'keep');
  const p = { ...touched, points: touched.points.map(q => ({ ...q, act: 'move' as const, m: 3 })) };

  it('минимум оставляет старый кабель, но закрывает нарушения', () => {
    const q = applyTier(p, 'min');
    expect(q.lines.map(l => l.act)).toEqual(['keep', 'keep']);
    expect(partHints(q).filter(h => h.k === 'bad' && h.fix)).toEqual([]);
    expect(q.tier).toBe('min');
  });

  it('оптимальный меняет старый алюминий там, где работаем, и не трогает остальное', () => {
    expect(applyTier(p, 'opt').lines.map(l => l.act)).toEqual(['swap', 'keep']);
  });

  it('с запасом добавляет реле, УЗИП, УЗО на остальные линии и 20 % места', () => {
    const q = applyTier(p, 'max');
    expect(q.devs.map(d => d.kind)).toEqual(expect.arrayContaining(['vr', 'spd']));
    expect(breakerOf(q, q.lines[1])).toMatchObject({ kind: 'rcbo', change: 'swap' });
    const a = panelAfter(q);
    expect((a.free ?? 0) / (a.box ?? 1)).toBeGreaterThanOrEqual(0.2);
  });

  it('переход между вариантами возвращает исходное, ручные решения остаются', () => {
    const own = setActs(p, { lines: ['b'] }, 'swap');
    expect(applyTier(applyTier(own, 'max'), 'min')).toEqual(applyTier(own, 'min'));
    expect(untier(applyTier(own, 'max')).lines[1].act).toBe('swap');
    const { tier: _t, ...back } = untier(applyTier(p, 'max'));
    void _t;
    expect(back).toEqual(p);
  });

  it('ручная правка статуса снимает пометку варианта', () => {
    const q = setActs(applyTier(p, 'opt'), { lines: ['a'] }, 'swap');
    expect(untier(q).lines[0].act).toBe('swap');
  });

  it('пометки варианта переживают сохранение', () => {
    const q = applyTier(p, 'max');
    expect(normPart(JSON.parse(JSON.stringify(q)))).toEqual(q);
  });

  it('сравнение: дороже вариант не дешевле, видны алюминий, место и штробы', () => {
    const names = compareTiers(p, () => 0).flatMap(v => partSpec(v.part).map(i => i.name));
    const book = priceBook(names, {}, {}, { ref: true }, 'Минск');
    const v = compareTiers(p, q => partTotal(q, undefined, book.prices, book.labor).total);
    expect(v.map(x => x.id)).toEqual(['min', 'opt', 'max']);
    expect(v[1].total).toBeGreaterThan(v[0].total);
    expect(v[2].total).toBeGreaterThan(v[1].total);
    expect(v[0].old).toEqual(['Розетки', 'Комната']);
    expect(v[1].old).toEqual(['Комната']);
    expect(v[0].chase).toBe(3);
    expect(v[1].chase).toBe(12);
  });
});

describe('смета частичных работ', () => {
  it('старое, что остаётся, в смету не входит', () => {
    const p = part([line({ apps: [{ ...kettle, was: true }] })], [IN, dev(), RCD]);
    expect(partSpec(p)).toEqual([]);
    expect(Object.values(partWorks(p)).every(n => n === 0)).toBe(true);
  });

  it('новая линия: кабель с запасом, дифавтомат, штроба, точка', () => {
    let p = part([line({ id: 'n', act: 'new', len: 10, apps: [kettle], cable: {} })], [IN]);
    p = addPoint(p, { zone: 'Кухня', k: 's', act: 'new', n: 2, line: 'n' });
    const by = new Map(partSpec(p).map(i => [i.name, i.n]));
    expect(by.get('ВВГнг(А)-LS 3×2,5')).toBe(11);
    expect([...by.keys()].some(k => /^Дифавтомат 1P\+N C16 30 мА/.test(k))).toBe(true);
    expect(by.get('Труба гофрированная ПВХ 20 мм')).toBe(11);
    expect(partWorks(p)).toMatchObject({ cable: 10, chase: 10, module: 2, socket: 2, demolish: 0 });
  });

  it('демонтаж и замена точек считаются отдельно', () => {
    let p = part([], []);
    p = addPoint(p, { zone: 'Кухня', k: 's', act: 'off', n: 3 });
    p = addPoint(p, { zone: 'Кухня', k: 'l', act: 'swap' });
    p = addPoint(p, { zone: 'Кухня', k: 'w', act: 'swap', sure: 'no' });
    expect(partWorks(p)).toMatchObject({ demolish: 4, light: 1, socket: 0, switch: 0 });
  });

  it('перенос на алюминиевой линии: медный кусок и переходные клеммы', () => {
    const p = addPoint(part([line({}, { metal: 'al' })], [IN, dev(), RCD]), { zone: 'Кухня', k: 's', act: 'move', line: 'a' });
    const q = { ...p, points: p.points.map(x => ({ ...x, m: 4 })) };
    const names = partSpec(q).map(i => i.name);
    expect(names).toContain('ВВГнг(А)-LS 3×2,5');
    expect(names).toContain('Клемма для соединения меди с алюминием');
    expect(partMiss(p)).toEqual(['Розетки: метры кабеля до новых точек']);
    expect(partMiss(q)).toEqual([]);
  });

  it('замена щитка: корпус, шины и сборка новых модулей', () => {
    const p = part([line()], [IN, dev(), RCD], { panel: { type: 'old', box: 6, sure: 'yes', swap: true } });
    const names = partSpec(p).map(i => i.name);
    expect(names).toEqual(expect.arrayContaining(['Щиток на 12 модулей', 'Шина N (нулевая)', 'Шина PE (заземления)']));
    expect(partWorks(p)).toMatchObject({ panel: 1, module: 0 });
  });

  it('все названия материалов, кроме клемм, имеют ориентировочную цену', () => {
    const p = applyTier(part([line({ act: 'swap', len: 9, apps: [kettle] })], [IN, dev(), RCD], { panel: { type: 'fuse', sure: 'yes' } }), 'max');
    const names = partSpec(p).map(i => i.name);
    const book = priceBook(names, {}, {}, { ref: true }, '');
    expect(names.filter(n => book.prices[n] === undefined)).toEqual([]);
    expect(partTotal(p, undefined, book.prices, book.labor).total).toBeGreaterThan(300);
  });

  it('линия без длины названа, итог помечен как неполный', () => {
    const p = part([line({ act: 'new', apps: [kettle], cable: {} }, {})].map(l => ({ ...l, cable: {} })), [IN]);
    expect(partMiss(p)).toEqual(['Розетки: длина']);
    expect(checkPart(p).state).toBe('check');
  });
});

describe('редкие случаи подсказок', () => {
  it('ввод больше допустимого для кабеля: ставит ближайший номинал, который кабель держит', () => {
    const p = part([line({ apps: [kettle] })], [{ ...IN, In: 63 }, dev(), RCD], { net: { ...newPart('room').net, sure: 'yes', alloc: 7, zs: 0.4, metal: 'al', sec: 6 } });
    const h = partHints(p).find(x => x.id === 'input:incab');
    expect(h?.fix?.label).toMatch(/^Поставить вводной \d+ А$/);
    const q = run(p, 'input:incab');
    expect(q.devs.find(d => d.kind === 'in')?.act).toBe('swap');
    expect(partHints(q).some(x => x.id === 'input:incab')).toBe(false);
  });

  it('старые нагрузки перегружают линию: предлагает заменить её', () => {
    const p = part([line({ apps: [{ name: 'Обогреватель', w: 2000, n: 3, was: true }] })], [IN, dev(), RCD]);
    expect(partHints(p).find(x => x.id === 'a:load')?.fix?.label).toBe('Заменить линию');
  });

  it('новый прибор перегружает линию: предлагает свою линию только ему', () => {
    const p = part([line({ apps: [{ name: 'Чайник', w: 2200, n: 1, was: true }, { name: 'Печь', w: 3000, n: 1 }] })], [IN, dev(), RCD]);
    const q = run(p, 'a:load');
    expect(q.lines[0].apps.map(a => a.name)).toEqual(['Чайник']);
    expect(q.lines[1]).toMatchObject({ act: 'new', name: 'Печь' });
  });

  it('плохая изоляция по замеру: линию меняют', () => {
    const p = part([line({ apps: [kettle] }, { ins: 0.2 })], [IN, dev(), RCD]);
    expect(run(p, 'a:ins').lines[0].act).toBe('swap');
  });

  it('автомат снимают, а линия остаётся: предлагает оставить автомат', () => {
    const p = part([line({ apps: [kettle] })], [IN, dev({ act: 'off' }), RCD]);
    const q = run(p, 'a:cut');
    expect(q.devs.find(d => d.id === 'd')?.act).toBe('keep');
  });

  it('пробки: новому аппарату нужен щиток с рейкой', () => {
    const p = part([line({ act: 'new', len: 10, apps: [kettle] })], [IN], { panel: { type: 'fuse', sure: 'yes' } });
    const q = run(p, 'panel:type');
    expect(q.panel.swap).toBe(true);
  });
});

describe('смета в других условиях', () => {
  const names = (p: Part) => partSpec(p).map(i => i.name).join('\n');

  it('три фазы: аппараты и кабель трёхфазной линии, реле на каждую фазу', () => {
    const net = { ...newPart('room').net, supply: 3 as const, sure: 'yes' as const, alloc: 15, zs: 0.3, metal: 'cu' as const, sec: 10, method: 'open' as const };
    const p = part([line({ act: 'new', type: 'power', name: 'Электроплита', three: true, len: 10, apps: [{ name: 'Электроплита', w: 7000, n: 1 }] })], [{ ...IN, act: 'swap', to: { In: 32 } }, dev({ id: 'v', kind: 'vr', In: undefined, act: 'new', line: undefined }), dev({ id: 's', kind: 'spd', In: undefined, act: 'new', line: undefined }), dev({ id: 'u', kind: 'rcd', In: 40, ma: 30, mod: 4, act: 'new', line: undefined })], { net });
    const text = names(p);
    expect(text).toContain('Вводной автомат 4P C32');
    expect(text).toMatch(/УЗО 4P 40 А 30 мА/);
    expect(text).toMatch(/ВВГнг\(А\)-LS 5×/);
    expect(text).toContain('Короб пластиковый');
    expect(partSpec(p).find(i => i.name.startsWith('Реле контроля'))?.n).toBe(3);
    expect(partWorks(p).chase).toBe(0);
  });

  it('аппараты без линии называются по виду и номиналу', () => {
    const p = part([], [IN, dev({ id: 'x', line: undefined, act: 'swap', to: { In: 25 } }), dev({ id: 'y', kind: 'rcbo', line: undefined, act: 'new', In: 16 }), dev({ id: 'z', kind: 'other', line: undefined, act: 'new', In: 20, name: 'Контактор' })]);
    const text = names(p);
    expect(text).toContain('Автомат 1P C25');
    expect(text).toContain('Дифавтомат 1P+N C16 30 мА');
    expect(text).toContain('Контактор');
  });

  it('метры до новой точки не вписаны: они названы, а кабель не выдуман', () => {
    const p = part([line({ apps: [kettle] })], [IN, dev(), RCD], { points: [{ id: 'q', zone: 'Кухня', k: 's', act: 'new', sure: 'yes', n: 2, line: 'a' }, { id: 'w', zone: 'Кухня', k: 's', act: 'new', sure: 'no', n: 1, line: 'a' }] });
    expect(partMiss(p)).toEqual(['Розетки: метры кабеля до новых точек', 'Точки без подтверждения: 1']);
    expect(partWorks(p)).toMatchObject({ socket: 2, cable: 0 });
  });
});
