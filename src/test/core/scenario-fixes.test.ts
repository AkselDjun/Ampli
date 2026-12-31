import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { callVerdict } from '../../core/callout';
import { checkGroups, checkItems, nextCheck, progress } from '../../core/checklist';
import { faultCase, faultText } from '../../core/fault';
import { newPart, type Part, type PartDev, type PartLine } from '../../core/partdata';
import { tierChanges } from '../../core/partoptions';
import { addNote, markStep } from '../../core/partsteps';
import { partReport } from '../../core/partreport';
import { sayOf } from '../../core/partsay';
import { newProject } from '../../core/project';
import { protocolLeaks } from '../../core/protocol';
import { blank, defaultCfg, mkLine } from '../../core/templates';
import type { Line } from '../../core/types';

const line = (o: Partial<PartLine> = {}): PartLine => ({ id: 'a', name: 'Розетки', type: 'socket', zone: 'Кухня', sure: 'yes', act: 'keep', apps: [], cable: { metal: 'cu', sec: 2.5, pe: 'yes', len: 12 }, ...o });
const dev = (o: Partial<PartDev> = {}): PartDev => ({ id: 'd', kind: 'mcb', act: 'keep', sure: 'yes', In: 16, curve: 'C', mod: 1, line: 'a', ...o });
const say = (text: string): Record<string, unknown>[] => sayOf(text, newPart('room')) as unknown as Record<string, unknown>[];

describe('частичные работы', () => {
  it('вариант называет и линии с заменённым аппаратом, и аппараты без линии', () => {
    const p: Part = { ...newPart('room'), lines: [line({ act: 'swap', auto: true }), line({ id: 'b', name: 'Свет' }), line({ id: 'c', name: 'Плита' })], devs: [dev(), dev({ id: 'e', line: 'b', act: 'swap', to: { kind: 'rcbo' }, auto: true }), dev({ id: 'v', kind: 'vr', act: 'new', In: 63, curve: undefined, line: undefined, auto: true })] };
    expect(tierChanges(p)).toEqual([{ line: 'a', name: 'Розетки' }, { line: 'b', name: 'Свет' }, { name: 'Реле напряжения 63 А' }]);
  });

  it('замечание в отчёте названо задачей, а не выполненной работой', () => {
    const p = addNote(newPart('room'), 'todo', 'розетка у окна искрит');
    const rep = (part: Part) => partReport({ ...newProject(blank(), 'Кухня'), part });
    expect(rep(p).left).toEqual(['Задача «розетка у окна искрит»: не выполнена']);
    expect(rep(markStep(p, 'todo:' + (p.todo?.[0].id ?? ''), true)).done).toEqual(['Задача «розетка у окна искрит»: выполнена']);
  });

  it('фраза без пауз: мощность не становится числом автоматов', () => {
    const got = say('варочная панель семь киловатт автомат тридцать два ампера');
    expect(got).toHaveLength(2);
    expect(got[0]).toMatchObject({ name: 'Варочная панель' });
    expect(got[1]).toMatchObject({ k: 'dev', dev: 'mcb', n: 1, In: 32 });
    expect(got[1]).not.toHaveProperty('left');
  });

  it('понимает «три по два с половиной» как сечение кабеля', () => {
    expect(say('новая линия кабель три по два с половиной')[0]).toMatchObject({ k: 'line', cable: { sec: 2.5, pe: 'yes' } });
  });
});

describe('живая проверка КЗ', () => {
  const group = (o: Partial<Line>, zs = 0.3) => {
    const a = calcAll([{ ...mkLine('Розетки', 'socket', 20, [['Чайник', 2000, 1]]), ...o }, mkLine('Плита', 'power', 5, [['Электроплита', 7000, 1]]), mkLine('Котёл', 'power', 5, [['Электрокотёл', 6000, 1]])], { ...defaultCfg(), zs });
    const f = faultCase(a, a.rows[0].l.id, a.rows[0].r.len, 'ln');
    if (!f) throw new Error('нет группы');
    return faultText(f);
  };
  it('при большом замере петли советует контакты и номинал, а не длину', () => {
    const t = group({ meas: { zs: '2.5' }, dev: { curve: 'D', In: 16 } });
    expect(t).toContain('Проверьте контакты');
    expect(t).toContain('кривой B');
    expect(t).not.toContain('Сократите линию');
    expect(group({ meas: { zs: '6' }, dev: { curve: 'B', In: 16 } })).not.toContain('с кривой B');
  });
  it('не советует сократить линию, когда мала сама петля на вводе', () => {
    expect(group({}, 3)).not.toContain('Сократите линию');
  });
  it('у длинной линии совет о длине остаётся', () => {
    expect(group({ len: '120', dev: { curve: 'D', In: 20 } })).toContain('Сократите линию');
  });
});

it('поиск неисправности не просит замер изоляции, который уже вписан', () => {
  const l = mkLine('Розетки', 'socket', 10, [['Чайник', 2000, 1]]);
  const a = calcAll([l], defaultCfg());
  const say2 = (ins?: string) => callVerdict({ sym: 'rcd', lines: { [l.id]: { m: 'trip', ...(ins ? { ins } : {}) } } }, a).findings.map(f => f.text).join(' ');
  expect(say2()).toContain('нужен замер изоляции');
  expect(say2('0.2')).not.toContain('нужен замер изоляции');
  expect(say2('0.2')).toContain('0,2 МОм меньше');
});

it('протокол не повторяет имя подщитка, совпавшее с помещением', () => {
  const m = (name: string, o: Partial<Line> = {}): Line => ({ ...mkLine(name, 'socket', 10, [['Чайник', 1000, 1]]), zone: ' Гараж ', meas: { leak: '2' }, ...o });
  const feed: Line = { ...mkLine('Гараж', 'power', 15, []), feed: { len: '15' } as unknown as Line['feed'] };
  const lines = [feed, m('Розетки 1', { board: feed.id }), m('Розетки 2', { board: feed.id })];
  const p = { ...newProject(blank(), 'Дом'), lines };
  expect(protocolLeaks(calcAll(lines, { ...defaultCfg(), prot: 'rcd' }, p)).map(x => x.zone)).toEqual(['Гараж']);
});

it('чек-лист однофазного объекта не спрашивает о фазах', () => {
  const rest = Object.fromEntries(checkItems(false).map(i => [i.id, true]));
  expect(checkItems(false).map(i => i.id)).not.toContain('phases');
  expect(progress(rest, false)).toEqual({ done: 9, total: 9 });
  expect(nextCheck(rest, false)).toBeUndefined();
  expect(checkGroups(rest, false)[0].items).toHaveLength(2);
  expect(progress(rest, true)).toEqual({ done: 9, total: 10 });
});
