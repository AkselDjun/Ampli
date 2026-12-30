import { describe, expect, it } from 'vitest';
import { newPart, normPart, type Part, type PartCable, type PartDev, type PartLine, type PartPoint } from '../../core/partdata';
import { addNote, deadSlots, delNote, isDone, markStep, partSteps, stepLeft } from '../../core/partsteps';
import { measOf, partReport } from '../../core/partreport';
import { panelSlots, slotPairs } from '../../core/partpanel';
import { nextOf } from '../../core/partnext';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import type { Project } from '../../core/types';

const line = (o: Partial<PartLine> = {}, cable: PartCable = {}): PartLine => ({ id: 'a', name: 'Розетки', type: 'socket', zone: 'Кухня', sure: 'yes', act: 'keep', apps: [], ...o, cable: { metal: 'cu', sec: 2.5, pe: 'yes', len: 12, ins: 20, zs: 0.8, ...cable } });
const dev = (o: Partial<PartDev> = {}): PartDev => ({ id: 'd', kind: 'mcb', act: 'keep', sure: 'yes', In: 16, curve: 'C', mod: 1, line: 'a', ...o });
const IN = dev({ id: 'i', kind: 'in', In: 40, mod: 2, line: undefined });
const pt = (o: Partial<PartPoint> = {}): PartPoint => ({ id: 'q', zone: 'Кухня', k: 's', n: 1, act: 'keep', sure: 'yes', line: 'a', ...o });
const part = (o: Partial<Part> = {}): Part => ({ ...newPart('room'), rooms: [{ id: 'k', name: 'Кухня', on: true }], lines: [line()], devs: [IN, dev()], points: [], panel: { type: 'mod', box: 24, sure: 'yes' }, net: { ...newPart('room').net, sure: 'yes', alloc: 10, zs: 0.4, metal: 'cu', sec: 10 }, ...o });
const ks = (p: Part): string[] => partSteps(p).map(s => s.k);
const step = (p: Part, k: string) => {
  const s = partSteps(p).find(x => x.k === k);
  if (!s) throw new Error('нет шага ' + k + ': ' + ks(p).join(', '));
  return s;
};
const project = (p: Part, o: Partial<Project> = {}): Project & { part: Part } => ({ ...newProject(blank(), 'Кухня'), lines: [], ...o, part: p });

describe('порядок работ', () => {
  it('пустой проект шагов не даёт', () => {
    expect(partSteps(part({ rooms: [], lines: [], devs: [] }))).toEqual([]);
  });

  it('замена линии: сначала отключить, потом снимать, прокладывать и работать в щитке', () => {
    const p = part({ lines: [line({ act: 'swap', len: 10, apps: [{ name: 'Чайник', w: 2200, n: 1 }] })], points: [pt({ act: 'swap', n: 3 })] });
    const k = ks(p);
    const order = ['shoot', 'cut', 'off', 'route', 'hide', 'put', 'meas', 'on', 'last'];
    expect(k.filter((x, i) => order.includes(x) && k.indexOf(x) === i)).toEqual(order);
    expect(step(p, 'put').list).toEqual(['Заменить 3 розетки']);
    expect(step(p, 'route').list[0]).toContain('10 м, с запасом 11 м');
  });

  it('снятый аппарат называется так, как он записан в щитке', () => {
    const off = (o: Partial<PartDev>): string => {
      const p = part({ lines: [line({ act: 'off' })], devs: [IN, dev({ act: 'off', ...o })] });
      return JSON.stringify([partSteps(p), partReport(project(p))]);
    };
    expect(off({ In: 25 })).toContain('автомат 1P C25');
    expect(off({ In: 25, curve: undefined })).toContain('автомат 1P 25 А');
    expect(off({ In: undefined })).toContain('автомат 1P, номинал неизвестен');
    expect(off({ kind: 'rcbo', In: 16, mod: 2, ma: 30 })).toContain('дифавтомат 1P+N C16 30 мА');
    for (const o of [{ In: 25 }, { In: undefined }]) expect(off(o)).not.toMatch(/Cnull|Cundefined/);
  });

  it('автомат линии известен: отключается только он, соседний остаётся', () => {
    const p = part({ lines: [line(), line({ id: 'b', name: 'Свет' })], devs: [IN, dev(), dev({ id: 'e', In: 10, line: 'b' })], points: [pt({ act: 'swap' })] });
    const s = step(p, 'cut');
    expect(s.dead).toEqual(['d']);
    expect(s.list[0]).toBe('Отключить C16 «Розетки»');
    expect([...deadSlots(panelSlots(p, 'was'), s)]).toEqual(['d']);
    expect(ks(p)).not.toContain('board');
  });

  it.each([
    ['автомат линии не найден', { devs: [IN] }],
    ['автомат записан предположительно без проверки', { devs: [IN, dev({ sure: 'no' })] }],
    ['точка без линии', { points: [pt({ act: 'off', line: undefined })] }]
  ])('%s: отключается весь ввод', (_, o) => {
    const p = part({ points: [pt({ act: 'swap' })], ...o });
    const s = step(p, 'cut');
    expect(s.dead).toBe('all');
    expect(s.warn).toContain('Верхние зажимы вводного автомата');
    expect(deadSlots(panelSlots(p, 'was'), s).size).toBe(panelSlots(p, 'was').length);
  });

  it('новая линия: ввод отключается перед щитком, а не раньше', () => {
    const p = part({ lines: [line({ id: 'n', name: 'Духовка', type: 'power', act: 'new', len: 8, apps: [{ name: 'Духовой шкаф', w: 3000, n: 1 }], cable: {} })], devs: [IN] });
    const list = partSteps(p);
    const cut = list.findIndex(s => s.k === 'cut');
    expect(list.findIndex(s => s.k === 'route')).toBeLessThan(cut);
    expect(list[cut + 1].k).toBe('board');
    expect(list[cut].dead).toBe('all');
  });

  it('замена корпуса или вводного: до него тоже нужно снять напряжение', () => {
    expect(step(part({ panel: { type: 'old', sure: 'yes', swap: true, box: 12 } }), 'board').warn).toContain('энергоснабжающей организацией');
    expect(step(part({ devs: [{ ...IN, act: 'swap', to: { In: 25 } }, dev()] }), 'cut').warn).toContain('энергоснабжающей организацией');
  });

  it('проверка напряжения начинается с проверки указателя', () => {
    const { list } = step(part({ points: [pt({ act: 'off' })] }), 'cut');
    const check = list.findIndex(x => x.startsWith('Проверьте указатель'));
    expect(check).toBeGreaterThan(-1);
    expect(list.findIndex(x => x.includes('фаза и ноль'))).toBeGreaterThan(check);
  });

  it('черновые точки в порядок работ не попадают', () => {
    const p = part({ points: [pt({ act: 'swap', sure: 'no' })] });
    expect(ks(p)).not.toContain('cut');
    expect(ks(p)).not.toContain('put');
  });

  it('неисправность: шаги поиска зависят от признака', () => {
    const p = part({ scen: 'fault', lines: [], devs: [] });
    expect(step(p, 'find').list).toEqual([]);
    expect(step({ ...p, fault: { sym: 'rcd' } }, 'find').list.length).toBeGreaterThan(2);
    expect(step({ ...p, fault: { sym: 'heat' } }, 'find').list[0]).toContain('Отключите линию');
    expect(nextOf(p)).toEqual({ k: 'steps', label: 'Искать неисправность' });
  });

  it('отметки, свои задачи и удаление задачи вместе с отметкой', () => {
    let p = addNote(part(), 'todo', '  Вынести мусор ');
    expect(addNote(p, 'todo', '   ')).toBe(p);
    const id = 'todo:' + p.todo?.[0].id;
    expect(partSteps(p).find(s => s.id === id)?.title).toBe('Вынести мусор');
    p = markStep(p, id, true, 5);
    expect(isDone(p, id)).toBe(true);
    expect(stepLeft(p).some(s => s.id === id)).toBe(false);
    expect(markStep(p, id, false)).not.toHaveProperty('done');
    p = delNote(p, 'todo', p.todo?.[0].id ?? '');
    expect(p.done).toBeUndefined();
    expect(p.todo).toEqual([]);
  });
});

describe('сравнение щитка', () => {
  it('аппарат остаётся на своём месте, новый и снятый видны только с одной стороны', () => {
    const p = part({ lines: [line(), line({ id: 'b', name: 'Старая', act: 'off' }), line({ id: 'n', name: 'Бойлер', type: 'power', act: 'new', len: 5, apps: [{ name: 'Водонагреватель', w: 2000, n: 1 }], cable: {} })], devs: [IN, dev(), dev({ id: 'e', line: 'b' })] });
    expect(slotPairs(p).map(q => [q.key, q.act, !!q.was, !!q.now])).toEqual([['i', 'keep', true, true], ['d', 'keep', true, true], ['e', 'off', true, false], ['l:n', 'new', false, true]]);
  });

  it('после выбора варианта ведёт к шагам, а когда всё сделано, к отчёту', () => {
    const p = part({ points: [pt({ act: 'swap' })] });
    expect(nextOf(p)?.k).toBe('plan');
    const q: Part = { ...p, tier: 'min' };
    expect(nextOf(q)).toEqual({ k: 'steps', label: 'Начать работы' });
    expect(nextOf(markStep(q, 'shoot', true))?.label).toMatch(/^Продолжить: осталось \d+$/);
    expect(nextOf(partSteps(q).reduce((r, s) => markStep(r, s.id, true), q))).toEqual({ k: 'report', label: 'Открыть отчёт' });
  });
});

describe('замеры после работ', () => {
  it('сохраняются, а невозможные значения отбрасываются', () => {
    expect(normPart(part({ sum: true, lines: [line({ meas: { ins: 500, zs: 0.6, ms: 25 } })] }))).toMatchObject({ sum: true, lines: [{ meas: { ins: 500, zs: 0.6, ms: 25 } }] });
    expect(normPart(part({ lines: [line({ meas: { ins: -1, zs: Number.NaN } })] }))?.lines[0].meas).toBeUndefined();
  });

  it.each([
    [{ ins: 0.5 }, true], [{ ins: 0.49 }, false],
    [{ zs: 1.43 }, true], [{ zs: 1.45 }, false],
    [{ ms: 300 }, true], [{ ms: 301 }, false]
  ])('%o: соответствие %s', (meas, ok) => {
    const l = line({ meas }, { ins: undefined, zs: undefined });
    expect(measOf(part({ lines: [l] }), l)?.ok).toBe(ok);
  });

  it('без номинала автомата петля не получает «Соответствует»', () => {
    const l = line({ meas: { zs: 0.5 } }, { ins: undefined, zs: undefined });
    expect(measOf(part({ lines: [l], devs: [IN] }), l)?.ok).toBeNull();
  });

  it('замер старого кабеля не засчитывается новому', () => {
    const l = line({ act: 'swap', len: 5 });
    expect(measOf(part({ lines: [l] }), l)).toBeNull();
  });
});

describe('отчёт заказчику', () => {
  const work = part({ lines: [line({ act: 'swap', len: 10 }), line({ id: 'b', name: 'Свет', sure: 'no' })], points: [pt({ act: 'swap', n: 3 })] });
  const all = (p: Part): Part => partSteps(p).reduce((q, s) => markStep(q, s.id, true), p);

  it('номинал и утечка в «Что было» пишутся как на аппарате', () => {
    const t = partReport(project(part({ devs: [IN, dev({ kind: 'rcbo', ma: 30 })], points: [pt({ act: 'swap' })] }))).was;
    expect(t).toEqual(['Щиток с DIN-рейкой, 24 модуля, вводной C40', 'Линия «Розетки», Кухня: медь 2,5 мм², с PE, осмотрено, дифавтомат C16, 30 мА']);
    expect(partSteps(part({ points: [pt({ act: 'off' })] })).find(s => s.k === 'off')?.list).toEqual(['Снять розетку']);
  });

  it('невыполненное не попадает в «Сделано»', () => {
    const r = partReport(project(work));
    expect(r.done).toEqual([]);
    expect(r.left.join('\n')).toContain('Замена линии «Розетки», Кухня');
    expect(r).toMatchObject({ ready: false, tone: 'warn' });
    const one = partReport(project(markStep(work, 'put:кухня', true)));
    expect(one.done).toEqual(['Кухня, замена: 3 розетки']);
  });

  it('непроверенное называется прямо и не выдаётся за норму', () => {
    const t = partReport(project(all(work))).unseen.join('\n');
    expect(t).toContain('Не осматривались линии: Свет');
    expect(t).toContain('Изоляция новых линий не измерена: Розетки');
    expect(t).toContain('Старая проводка внутри стен не вскрывалась');
    expect(t).toContain('СП 4.04.04-2023');
  });

  it('оставшееся нарушение делает вывод красным и объясняется простыми словами', () => {
    const p = all(part({ lines: [line({}, { metal: 'al' })], devs: [IN, dev({ In: 25 })], points: [pt({ act: 'new', m: 2 })] }));
    const r = partReport(project(p));
    expect(r.tone).toBe('bad');
    expect(r.verdict).toContain('Остались нарушения');
    expect(r.advice.find(a => a.id.startsWith('amp:'))).toMatchObject({ bad: true, where: ['Розетки'] });
    expect(r.advice[0].bad).toBe(true);
  });

  it('плохой замер новой линии тоже нарушение', () => {
    const p = all(part({ lines: [line({ act: 'swap', len: 10, meas: { ins: 0.1 } })] }));
    expect(partReport(project(p)).tone).toBe('bad');
  });

  it('неисправность, свои рекомендации и фото по разделам', () => {
    const p = addNote(part({ scen: 'fault', fault: { sym: 'heat', found: 'Ослаб зажим', fix: 'Клемма заменена' } }), 'adv', 'Проверить через год');
    const ph = (id: string, tag: 'before' | 'after' | 'wall', at = 'part@panel') => ({ id, tag, line: at, note: '', at: 1 });
    const r = partReport(project(p, { photos: [ph('1', 'after'), ph('2', 'before'), ph('3', 'before', 'x')] }));
    expect(r.fault).toEqual({ sym: 'Греется или пахнет', found: 'Ослаб зажим', fix: 'Клемма заменена' });
    expect(r.advice.map(a => a.title)).toContain('Проверить через год');
    expect(r.photos.map(g => [g.title, g.list.map(x => x.id)])).toEqual([['До', ['2']], ['После', ['1']]]);
  });
});
