import { describe, expect, it } from 'vitest';
import type { Line, Project } from '../../core/types';
import type { Visit } from '../../core/visits';
import type { NoticeCtx } from '../../core/notices';
import { NOTICE_TYPES, demoNotices, noticesOf } from '../../core/notices';
import { calcAll } from '../../core/calc';
import { allRows } from '../../core/boards';
import { snapshot } from '../../core/sent';
import { newProject } from '../../core/project';
import { sample } from '../demo';
import { examples } from '../../core/examples';
import { emptyProfile } from '../../core/profile';
import { CHECK_ITEMS, checkItems } from '../../core/checklist';
import { normPart } from '../../core/partdata';

const NOW = new Date(2026, 11, 30, 9, 0).getTime();
const HOUR = 3_600_000;
const ctx: NoticeCtx = { brand: emptyProfile(), pack: ['proto', 'accept'] };
const v = (id: string, day: string, more: Partial<Visit> = {}): Visit => ({ id, kind: 'measure', day, ...more });
const p = (id: string, more: Partial<Project> = {}): Project => ({ ...newProject({ ...sample(), sample: false }, 'Ленина ' + id), id, updated: NOW - HOUR, ...more });
const of = (x: Project, c: NoticeCtx = ctx, now = NOW) => noticesOf([x], c, now);
const line = (q: Project, i: number, patch: Partial<Line>): Project => ({ ...q, lines: q.lines.map((l, k) => (k === i ? { ...l, ...patch } : l)) });
const sent = (q: Project, total?: number): Project => ({ ...q, stage: 1, sent: snapshot(allRows(calcAll(q.lines, q.cfg)), NOW - 5 * HOUR, total, { c: calcAll(q.lines, q.cfg).c, work: q.work }) });
const measured = { zs: '0.6', ins: '5', rcd: '20', leak: '1' };

describe('опасное нарушение', () => {
  it('собирает нарушения объекта в одну запись и закрывается после исправления', () => {
    const ok = p('5');
    expect(of(ok)).toEqual([]);
    const one = line(ok, 0, { meas: { ins: '0.1' } });
    const [n] = of(one);
    expect(n).toMatchObject({ key: 'danger:5', type: 'danger', level: 'crit', title: 'Нарушение', name: 'Ленина 5', place: { k: 'group', id: one.lines[0].id }, quiet: true });
    expect(n.text).toContain('изоляции');
    const two = line(one, 1, { meas: { ins: '0.2' } });
    expect(of(two)).toHaveLength(1);
    expect(of(two)[0]).toMatchObject({ title: '2 нарушения' });
    expect(of(two)[0].items.map(x => x.place)).toEqual([{ k: 'group', id: two.lines[0].id }, { k: 'group', id: two.lines[1].id }]);
    expect(of(line(two, 0, { meas: undefined }))[0].title).toBe('Нарушение');
  });

  it('не меняет отпечаток, когда меняются только числа', () => {
    const q = p('5');
    const at = (ins: string) => of(line(q, 0, { meas: { ins } }))[0].parts;
    expect(at('0.1')).toEqual(at('0.2'));
  });

  it('ведёт в «Параметры сети», когда нарушение в мощности ввода', () => {
    const q = p('5');
    const [n] = of({ ...q, cfg: { ...q.cfg, alloc: 1 } });
    expect(n.items.map(x => x.place)).toContainEqual({ k: 'net' });
  });

  it('молчит у примеров и архива', () => {
    const bad = line(p('5'), 0, { meas: { ins: '0.1' } });
    expect(of({ ...bad, sample: true })).toEqual([]);
    expect(of({ ...bad, archived: 5 })).toEqual([]);
  });

  it('находит нарушение и нехватку места в частичных работах', () => {
    const part = normPart({
      scen: 'add', rooms: [{ id: 'r', name: 'Кухня', on: true }], panel: { type: 'mod', box: 1, sure: 'yes' },
      net: { supply: 1, ko: 0.4, sure: 'yes', method: 'wall', walls: 'brick' },
      lines: [{ id: 'l1', name: 'Плита', type: 'power', zone: 'Кухня', act: 'new', len: 10, apps: [{ name: 'Варочная панель', w: 7000, n: 1 }] }],
      devs: [{ id: 'd1', kind: 'in', act: 'keep', sure: 'yes', In: 25, poles: 2 }]
    });
    const n = of(p('6', { lines: [], part }));
    expect(n[0].type).toBe('danger');
    expect(n[0].items.some(x => x.text.includes('В щитке не хватает места') && x.place.k === 'part' && x.place.tab === 'panel')).toBe(true);
  });
});

describe('даты и свои напоминания', () => {
  it('показывает сегодня, завтра и просроченное, а позже молчит', () => {
    const n = of(p('5', { visits: [v('a', '2026-12-30', { time: '10:00' }), v('b', '2026-12-31', { kind: 'buy' }), v('c', '2026-12-28', { kind: 'rough' }), v('d', '2027-01-01'), v('e', '2026-12-30', { done: true })] }));
    expect(n.map(x => [x.type, x.title])).toEqual([['date', 'Просрочено: черновые работы, 28.12.2026'], ['date', 'Сегодня в 10:00 замер'], ['date', 'Завтра закупка']]);
    expect(n.map(x => x.place.k)).toEqual(['walk', 'date', 'shop']);
  });

  it('после переноса это новое уведомление, у сданного объекта дат нет', () => {
    const at = (day: string) => of(p('5', { visits: [v('a', day)] }))[0].key;
    expect(at('2026-12-30')).not.toBe(at('2026-12-31'));
    expect(of(p('5', { visits: [v('a', '2026-12-30')], stage: 4 }))).toEqual([]);
  });

  it('своё напоминание ведёт к группе или помещению, а без них к дате', () => {
    const q = p('5');
    const own = (more: Partial<Visit>) => of({ ...q, visits: [v('a', '2026-12-30', { kind: 'own', name: 'Привезти рамки', ...more })] })[0];
    expect(own({ zone: 'Кухня', time: '12:00' })).toMatchObject({ type: 'mine', title: 'Привезти рамки', place: { k: 'room', zone: 'Кухня' } });
    expect(own({ zone: 'Кухня', time: '12:00' }).text).toBe('Сегодня в 12:00, Кухня');
    expect(own({ line: q.lines[2].id }).place).toEqual({ k: 'group', id: q.lines[2].id });
    expect(own({ line: 'нет такой' }).place).toEqual({ k: 'date', id: 'a' });
    expect(own({ zone: 'Чердак' }).place).toEqual({ k: 'date', id: 'a' });
  });

  it('считает день по часам устройства', () => {
    const q = p('5', { visits: [v('a', '2026-12-31')] });
    expect(of(q, ctx, new Date(2026, 11, 30, 23, 59).getTime())[0].title).toBe('Завтра замер');
    expect(of(q, ctx, new Date(2026, 11, 31, 0, 1).getTime())[0].title).toBe('Сегодня замер');
  });
});

describe('смета устарела', () => {
  it('одна запись на объект, ведёт к изменениям и закрывается, когда правка возвращена', () => {
    const was = sent(p('5'));
    expect(of(was)).toEqual([]);
    const len = was.lines[0].len;
    const now = line(line(was, 0, { len: 31 }), 1, { len: 32 });
    const [n, ...rest] = of(now);
    expect(rest).toEqual([]);
    expect(n).toMatchObject({ key: 'stale:5', title: 'Смета устарела', place: { k: 'changes' }, after: now.updated + 600_000 });
    expect(n.text).toBe('Изменились 2 группы.');
    expect(of(line(line(now, 0, { len }), 1, { len: was.lines[1].len }))).toEqual([]);
  });

  it('замечает новую сумму', () => {
    const q = sent(p('5'), 1000);
    expect(of(q, { ...ctx, total: () => 1000 })).toEqual([]);
    expect(of(q, { ...ctx, total: () => 1200 })[0].text.replace(/\s/g, ' ')).toBe('Сумма была 1 000 BYN, стала 1 200 BYN.');
  });

  it('обновлённая ссылка закрывает запись, старая ведёт к ссылке после записи изменений', () => {
    const live = { id: 'x', key: 'k', at: NOW - 4 * HOUR, till: NOW + 1000 * HOUR, mark: 'm' };
    const q = { ...line(sent(p('5')), 0, { len: 31 }), live } as Project;
    expect(of(q, { ...ctx, linkSame: () => true })).toEqual([]);
    expect(of(q, { ...ctx, linkSame: () => false })[0].text).toContain('Заказчик по ссылке видит прежнюю смету.');
    const kept = { ...sent(p('5')), live, orders: [{ n: 1, at: NOW - HOUR, base: 1, total: 2, lines: ['x'], extras: [] }] } as Project;
    expect(of(kept, { ...ctx, linkSame: () => false })[0]).toMatchObject({ title: 'Ссылка на смету устарела', place: { k: 'link' } });
    expect(of(kept, { ...ctx, linkSame: () => true })).toEqual([]);
  });
});

describe('не готово к сдаче', () => {
  const ready = (q: Project): Project => ({
    ...q, lines: q.lines.map(l => ({ ...l, meas: measured })), checks: Object.fromEntries(CHECK_ITEMS.map(i => [i.id, true])),
    acts: { start: '2026-12-01', end: '2026-12-29', warranty: 24 }, proto: { date: '2026-12-29', device: 'MI 3102', num: '', by: '' } as Project['proto'],
    signs: { client: 'data:image/png;base64,AA', master: 'data:image/png;base64,AA' }
  });

  it('перечисляет незакрытое одной записью и ведёт к первому', () => {
    const q = p('5', { stage: 3 });
    const got = of(q);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ key: 'ready:5', title: 'Не готово к сдаче' });
    expect(got[0].text).toContain('Осталось: замеры ' + q.lines.length + ' групп, ' + checkItems(false).length + ' пунктов чек-листа');
    expect(got[0].place).toMatchObject({ k: 'meas' });
    const later = of({ ...ready(q), signs: undefined });
    expect(later[0].place).toEqual({ k: 'docs', at: 'signs' });
    expect(of(ready(q))).toEqual([]);
  });

  it('перед сдачей не дублирует дату, а без долгов оставляет только дату', () => {
    const visits = [v('h', '2026-12-31', { kind: 'handover' })];
    const got = of(p('5', { stage: 2, visits }));
    expect(got.map(x => [x.type, x.title])).toEqual([['ready', 'Сдача завтра']]);
    expect(got[0].visit?.id).toBe('h');
    expect(of(ready(p('5', { stage: 2, visits }))).map(x => x.title)).toEqual(['Завтра сдача']);
    expect(noticesOf([p('5', { stage: 2, visits })], ctx, NOW, ['ready']).map(x => x.type)).toEqual(['date']);
    expect(of(p('5', { stage: 2 }))).toEqual([]);
  });
});

describe('старая проводка', () => {
  it('напоминает с этапа «Монтаж», пока обследование не начато', () => {
    const q = line(line(p('5', { stage: 2 }), 0, { have: ['cab'] }), 1, { have: ['cab'] });
    expect(of(q)).toMatchObject([{ key: 'old:5', title: 'Старая проводка не проверена', text: 'Старый кабель 2 групп.', place: { k: 'old' } }]);
    expect(of({ ...q, stage: 1 })).toEqual([]);
    expect(of({ ...q, old: { metal: 'cu', sec: 2.5, pe: 'yes', net: '', panel: '', ins: '', age: '', signs: [] } })).toEqual([]);
  });
});

describe('выключенные виды', () => {
  it('убирает вид, но не опасные нарушения', () => {
    const q = line(p('5', { visits: [v('a', '2026-12-30')] }), 0, { meas: { ins: '0.1' } });
    expect(noticesOf([q], ctx, NOW, ['date', 'danger']).map(x => x.type)).toEqual(['danger']);
  });
});

describe('учебные уведомления', () => {
  const at = new Date(2026, 11, 30, 12).getTime();
  const made = examples(at);
  const ctx = { brand: emptyProfile(), pack: ['hidden', 'accept', 'proto'] };

  it('в трёх примерах есть все виды уведомлений', () => {
    const types = new Set(made.flatMap(x => demoNotices(x, ctx, at)).map(n => n.type));
    expect([...types].sort()).toEqual([...NOTICE_TYPES].sort());
  });

  it('в общий список примеры не попадают, а обычный проект не даёт учебных', () => {
    expect(noticesOf(made, ctx, at)).toEqual([]);
    expect(demoNotices({ ...made[0], demo: undefined }, ctx, at)).toEqual([]);
  });
});
