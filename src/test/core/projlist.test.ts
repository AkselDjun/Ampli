import { describe, expect, it } from 'vitest';
import { newProject, normProject } from '../../core/project';
import { blank } from '../../core/templates';
import type { Project } from '../../core/types';
import { filterCounts, isArchived, matchFilter, matchQuery, projMoney, projNext, projSummary, sortProjects } from '../../core/projlist';
import { sample } from '../demo';

const now = new Date(2026, 11, 16, 12, 0).getTime();
const day = 86400000;

const make = (name: string, extra: Partial<Project> = {}): Project => ({ ...newProject({ ...sample(), sample: false }, name), ...extra });

const list: Project[] = [
  make('Квартира Петровых', { address: 'Минск, Сурганова 24', client: 'Петров А. В.', stage: 2, deal: { tier: 'safe', drop: [], total: 4860, at: now - 9 * day }, updated: now }),
  make('Дом в Колодищах', { client: 'Ковалёва Н. С.', stage: 1, sent: { at: now - 3 * day, lines: [], total: 11240 }, updated: now - day }),
  make('Офис на Немиге', { updated: now - 2 * day }),
  make('Студия', { stage: 3, deal: { tier: 'base', drop: [], total: 2310, at: now - 30 * day }, updated: now - 4 * day }),
  make('Коттедж', { stage: 4, deal: { tier: 'max', drop: [], total: 15400, at: now - 200 * day }, acts: { start: '2025-11-02', end: '2025-12-30', warranty: 24, recheck: 1 }, updated: now - 60 * day }),
  make('Старый объект', { stage: 4, archived: now - 10 * day, updated: now - 300 * day }),
  { ...newProject({ ...sample(), sample: true }, 'Пример'), stage: 2, deal: { tier: 'base', drop: [], total: 999, at: now } }
];

describe('projMoney', () => {
  it('берёт согласованную сумму, а после записанных изменений сумму последнего изменения', () => {
    expect(projMoney(list[0])).toEqual({ total: 4860, agreed: true });
    const withOrder = { ...list[0], orders: [{ n: 1, at: now, base: 4860, total: 5180, lines: [], extras: [] }] };
    expect(projMoney(withOrder)).toEqual({ total: 5180, agreed: true });
  });

  it('без согласования показывает отправленную смету, без сметы ничего', () => {
    expect(projMoney(list[1])).toEqual({ total: 11240, agreed: false, at: now - 3 * day });
    expect(projMoney(list[2])).toBeNull();
    expect(projMoney({ ...list[2], sent: { at: now, lines: [] } })).toBeNull();
  });
});

describe('фильтры', () => {
  it('архив виден только в своём фильтре', () => {
    const old = list[5];
    expect(isArchived(old)).toBe(true);
    expect(matchFilter(old, 'all', now)).toBe(false);
    expect(matchFilter(old, 's4', now)).toBe(false);
    expect(matchFilter(old, 'archive', now)).toBe(true);
    expect(matchFilter(list[0], 'archive', now)).toBe(false);
  });

  it('«В работе» не считает сданные объекты и примеры', () => {
    expect(list.filter(p => matchFilter(p, 'work', now)).map(p => p.name)).toEqual(['Квартира Петровых', 'Дом в Колодищах', 'Офис на Немиге', 'Студия']);
  });

  it('считает число объектов в каждом фильтре', () => {
    const c = filterCounts(list, now);
    expect(c.all).toBe(6);
    expect(c.work).toBe(4);
    expect([c.s0, c.s1, c.s2, c.s3, c.s4]).toEqual([1, 1, 2, 1, 1]);
    expect(c.due).toBe(1);
    expect(c.archive).toBe(1);
  });

  it('ищет по названию, адресу, заказчику и исполнителю без учёта регистра', () => {
    expect(matchQuery(list[0], 'сурганова')).toBe(true);
    expect(matchQuery(list[1], 'КОВАЛЁВА')).toBe(true);
    expect(matchQuery(list[2], '  ')).toBe(true);
    expect(matchQuery(list[2], 'петров')).toBe(false);
    expect(matchQuery({ ...list[2], author: 'Ковальчук' }, 'ковальчук')).toBe(true);
  });
});

describe('sortProjects', () => {
  const names = (xs: Project[]) => xs.map(x => x.name);
  const live = list.slice(0, 5);

  it('по умолчанию последние правки сверху и не меняет исходный список', () => {
    const before = names(live);
    expect(names(sortProjects(live, 'recent'))).toEqual(['Квартира Петровых', 'Дом в Колодищах', 'Офис на Немиге', 'Студия', 'Коттедж']);
    expect(names(live)).toEqual(before);
  });

  it('по названию, по этапу и по сумме сметы', () => {
    expect(names(sortProjects(live, 'name'))).toEqual(['Дом в Колодищах', 'Квартира Петровых', 'Коттедж', 'Офис на Немиге', 'Студия']);
    expect(names(sortProjects(live, 'stage'))).toEqual(['Офис на Немиге', 'Дом в Колодищах', 'Квартира Петровых', 'Студия', 'Коттедж']);
    expect(names(sortProjects(live, 'sum'))).toEqual(['Коттедж', 'Дом в Колодищах', 'Квартира Петровых', 'Студия', 'Офис на Немиге']);
  });
});

describe('projSummary', () => {
  it('считает объекты в работе, сметы без ответа, согласованное и проверки без примеров и архива', () => {
    const s = projSummary(list, now);
    expect(s.work).toBe(4);
    expect(s.byStage).toEqual([1, 1, 1, 1]);
    expect(s.waiting).toEqual({ n: 1, total: 11240, since: now - 3 * day, late: 1 });
    expect(s.agreed).toEqual({ n: 2, total: 7170 });
    expect(s.due.n).toBe(1);
    expect(s.due.first?.name).toBe('Коттедж');
  });

  it('пустой список даёт нули', () => {
    const s = projSummary([], now);
    expect(s.work).toBe(0);
    expect(s.waiting).toEqual({ n: 0, total: 0 });
    expect(s.agreed).toEqual({ n: 0, total: 0 });
    expect(s.due).toEqual({ n: 0 });
  });
});

describe('projNext', () => {
  it('на расчёте подсказывает по приборам и нарушениям', () => {
    expect(projNext({ ...newProject(blank(), 'Пусто') }, now)).toEqual({ text: 'Впишите приборы в группы', tone: '' });
    expect(projNext(list[2], now).text).toMatch(/^Нарушений нет|^Исправьте/);
    const bad = make('Плохой', { lines: [{ ...sample().lines[0], dev: { In: 6 }, apps: [{ id: 'z', name: 'Духовой шкаф', w: 3500, n: 1 }] }] });
    expect(projNext(bad, now).tone).toBe('bad');
  });

  it('на следующих этапах говорит, чего ждём', () => {
    expect(projNext(list[1], now)).toEqual({ text: 'Смета без ответа 3 дня', tone: 'warn' });
    expect(projNext(list[0], now).text).toBe('Пройдите чек-лист и внесите замеры по каждой группе');
    expect(projNext(list[3], now).text).toBe('Подпишите акты с заказчиком и передайте паспорт щитка');
  });

  it('у сданного объекта показывает проверку или гарантию', () => {
    expect(projNext(list[4], now)).toEqual({ text: 'Скоро проверка: 30.12.2026', tone: 'warn' });
    const warranty = { ...list[4], acts: { start: '2026-11-02', end: '2026-11-30', warranty: 24 } };
    expect(projNext(warranty, now)).toEqual({ text: 'Гарантия до 30.11.2028', tone: '' });
    expect(projNext({ ...list[4], acts: undefined }, now)).toEqual({ text: 'Объект сдан', tone: '' });
  });

  it('напоминает о проверке на любом этапе', () => {
    const old = { ...list[2], acts: { start: '2020-01-10', end: '2020-02-01', warranty: 12, recheck: 3 } };
    expect(projNext(old, now)).toEqual({ text: 'Пора проверить, срок 01.02.2023', tone: 'warn' });
  });

  it('у архивного проекта называет дату переноса в архив', () => {
    expect(projNext(list[5], now).text).toMatch(/^В архиве с \d{2}\.\d{2}\.\d{4}$/);
  });
});

describe('архив в данных проекта', () => {
  it('сохраняет отметку архива и отбрасывает мусор', () => {
    const base = newProject(blank(), 'А');
    expect(normProject({ ...base, archived: 1765000000000 })?.archived).toBe(1765000000000);
    expect(normProject({ ...base, archived: 'вчера' })?.archived).toBeUndefined();
    expect(normProject({ ...base, archived: -5 })?.archived).toBeUndefined();
    expect(normProject(base)).not.toHaveProperty('archived');
  });
});
