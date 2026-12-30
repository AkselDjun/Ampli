import { describe, expect, it } from 'vitest';
import type { Notice } from '../../core/notices';
import { EMPTY_BOX, arrange, countOf, inQuiet, isUnread, normBox, popOf, readAll, readOne, snoozeFor, snoozeOptions, syncBox } from '../../core/noticebox';

const NOW = new Date(2026, 11, 30, 9, 0).getTime();
const HOUR = 3_600_000;
const n = (key: string, more: Partial<Notice> = {}): Notice => ({ key, type: 'date', level: 'high', project: 'p1', name: 'Ленина 5', title: key, text: '', parts: [key], items: [], place: { k: 'net' }, act: 'Открыть', ...more });
const crit = (parts: string[], more: Partial<Notice> = {}) => n('danger:p1', { type: 'danger', level: 'crit', parts, ...more });
const start = syncBox(EMPTY_BOX, [], ['p1'], NOW - 48 * HOUR);
const flat = (v: ReturnType<typeof arrange>) => ({ crit: v.crit.map(x => x.key), today: v.today.map(x => x.key), before: v.before.map(x => x.key), later: v.later.map(x => x.key), old: v.old.map(x => x.key) });

describe('создание и отсутствие дублей', () => {
  it('одно событие после повторных проходов остаётся одной записью', () => {
    let b = start;
    for (let i = 0; i < 3; i++) b = syncBox(b, [n('date:a')], ['p1'], NOW + i);
    const v = arrange(b, [n('date:a')], NOW);
    expect(flat(v).today).toEqual(['date:a']);
    expect(v.count).toBe(1);
    expect(syncBox(b, [n('date:a')], ['p1'], NOW + 9)).toBe(b);
  });

  it('на следующий день непрочитанное уходит в «Раньше», а событие на сегодня остаётся в «Сегодня»', () => {
    const b = syncBox(start, [n('stale:p1'), n('date:a')], ['p1'], NOW - 24 * HOUR);
    expect(flat(arrange(b, [n('stale:p1'), n('date:a', { day: '2026-12-30' })], NOW))).toMatchObject({ today: ['date:a'], before: ['stale:p1'] });
  });

  it('ждёт десять минут после правки, но показанное раньше не прячет', () => {
    const x = n('stale:p1', { after: NOW + 1000 });
    expect(arrange(syncBox(start, [x], ['p1'], NOW), [x], NOW).count).toBe(0);
    const b = syncBox(start, [n('stale:p1')], ['p1'], NOW - HOUR);
    expect(arrange(syncBox(b, [x], ['p1'], NOW), [x], NOW).count).toBe(1);
  });
});

describe('прочитано и автозакрытие', () => {
  it('прочитанное не считается, а после исправления и повтора приходит снова', () => {
    const list = [n('date:a')];
    let b = readOne(syncBox(start, list, ['p1'], NOW), list[0]);
    expect(isUnread(b, list[0])).toBe(false);
    expect(arrange(b, list, NOW).count).toBe(0);
    b = syncBox(b, [], ['p1'], NOW);
    expect(b.seen['date:a']).toBeUndefined();
    b = syncBox(b, list, ['p1'], NOW);
    expect(arrange(b, list, NOW).count).toBe(1);
  });

  it('новое нарушение делает прочитанную запись непрочитанной, исчезнувшее нет', () => {
    const b = readOne(syncBox(start, [crit(['a', 'b'])], ['p1'], NOW), crit(['a', 'b']));
    expect(isUnread(b, crit(['a']))).toBe(false);
    expect(isUnread(b, crit(['a', 'c']))).toBe(true);
  });

  it('«Прочитать все» не трогает отложенное и другие объекты', () => {
    const list = [n('date:a'), n('date:b', { project: 'p2' })];
    const b = readAll(syncBox(start, list, ['p1', 'p2'], NOW), [list[0]]);
    expect(list.map(x => isUnread(b, x))).toEqual([false, true]);
  });

  it('помнит прочитанное у вида, который временно выключен', () => {
    const b = { ...readOne(syncBox(start, [n('date:a')], ['p1'], NOW), n('date:a')), off: ['date' as const] };
    expect(syncBox(b, [], ['p1'], NOW).seen['date:a']).toBeDefined();
  });
});

describe('отложить', () => {
  it('прячет до срока и возвращает непрочитанным', () => {
    const list = [n('date:a')];
    const b = snoozeFor(readOne(syncBox(start, list, ['p1'], NOW), list[0]), list[0], NOW + HOUR, NOW);
    expect(flat(arrange(b, list, NOW)).later).toEqual(['date:a']);
    expect(arrange(b, list, NOW).count).toBe(0);
    const back = arrange(b, list, NOW + HOUR);
    expect(flat(back).today).toEqual(['date:a']);
    expect(back.count).toBe(1);
  });

  it('опасное нарушение откладывается не дольше суток и возвращается раньше, если нарушений стало больше', () => {
    const b = snoozeFor(syncBox(start, [crit(['a'])], ['p1'], NOW), crit(['a']), NOW + 7 * 24 * HOUR, NOW);
    expect(b.snooze['danger:p1'].till).toBe(NOW + 24 * HOUR);
    expect(flat(arrange(b, [crit(['a'])], NOW)).crit).toEqual([]);
    expect(flat(arrange(b, [crit(['a', 'b'])], NOW)).crit).toEqual(['danger:p1']);
    expect(flat(arrange(b, [crit(['a'])], NOW + 24 * HOUR)).crit).toEqual(['danger:p1']);
  });

  it('предлагает час, вечер, завтра и неделю, а для опасного без недели', () => {
    const ids = (x: Notice, at = NOW) => snoozeOptions(x, at).map(o => o.id);
    expect(ids(n('a'))).toEqual(['hour', 'evening', 'morning', 'week']);
    expect(ids(crit(['a']))).toEqual(['hour', 'evening', 'morning']);
    expect(ids(n('a'), new Date(2026, 11, 30, 18, 30).getTime())).toEqual(['hour', 'morning', 'week']);
    expect(snoozeOptions(n('a'), NOW)[2].till).toBe(new Date(2026, 11, 31, 8, 0).getTime());
    expect(snoozeOptions(n('a'), NOW)[1].till).toBe(new Date(2026, 11, 30, 18, 0).getTime());
  });
});

describe('первый запуск', () => {
  const list = [crit(['a']), n('stale:p1', { type: 'stale' }), n('date:a', { day: '2026-12-28' }), n('date:b', { day: '2026-12-30' })];

  it('складывает накопившееся в одну сводку, а сегодняшнее показывает отдельно', () => {
    const b = syncBox(EMPTY_BOX, list, ['p1'], NOW);
    const v = arrange(b, list, NOW);
    expect(flat(v)).toMatchObject({ crit: [], today: ['date:b'], old: ['danger:p1', 'date:a', 'stale:p1'] });
    expect(v.count).toBe(2);
  });

  it('после прочтения сводка раскладывается по списку без счётчика', () => {
    const b = readAll(syncBox(EMPTY_BOX, list, ['p1'], NOW), list.slice(0, 3));
    const v = arrange(b, list, NOW);
    expect(flat(v)).toMatchObject({ crit: ['danger:p1'], old: [] });
    expect(v.count).toBe(1);
  });

  it('новое после первого запуска в сводку не попадает', () => {
    const b = syncBox(syncBox(EMPTY_BOX, list, ['p1'], NOW), [...list, n('stale:p2', { project: 'p2' })], ['p1', 'p2'], NOW);
    expect(flat(arrange(b, [...list, n('stale:p2', { project: 'p2' })], NOW)).today).toContain('stale:p2');
  });

  it('пачка объектов из аккаунта тоже приходит сводкой', () => {
    const many = ['a', 'b', 'c'].map(x => n('stale:' + x, { project: x }));
    expect(flat(arrange(syncBox(start, many, ['p1', 'a', 'b', 'c'], NOW), many, NOW))).toMatchObject({ old: ['stale:a', 'stale:b', 'stale:c'], today: [] });
  });

  it('одну запись не прячет в сводку', () => {
    const b = syncBox(EMPTY_BOX, [list[1]], ['p1'], NOW);
    expect(flat(arrange(b, [list[1]], NOW))).toMatchObject({ old: [], today: ['stale:p1'] });
  });
});

describe('счётчик и фильтр', () => {
  it('нарушение на этапе «Расчёт» стоит в списке, но не считается', () => {
    const x = crit(['a'], { quiet: true });
    const v = arrange(syncBox(start, [x], ['p1'], NOW), [x], NOW);
    expect(flat(v).crit).toEqual(['danger:p1']);
    expect(v.count).toBe(0);
  });

  it('фильтр по объекту оставляет его записи, счётчик на колокольчике общий', () => {
    const list = [n('date:a'), n('date:b', { project: 'p2' })];
    const b = syncBox(start, list, ['p1', 'p2'], NOW);
    expect(flat(arrange(b, list, NOW, 'p2')).today).toEqual(['date:b']);
    expect(countOf(b, list, NOW)).toBe(2);
  });
});

describe('всплывающее сообщение и тихие часы', () => {
  const at = new Date(2026, 11, 30, 10, 0).getTime();
  const x = n('date:a', { day: '2026-12-30', at });
  const b = syncBox(start, [x], ['p1'], NOW - HOUR);

  it('появляется за час до события и один раз', () => {
    expect(popOf(b, [x], at - HOUR - 1)).toBeUndefined();
    const hit = popOf(b, [x], at - HOUR);
    expect(hit?.notice.key).toBe('date:a');
    expect(popOf({ ...b, pop: { 'date:a': hit?.stamp ?? 0 } }, [x], at - HOUR + 1)).toBeUndefined();
    expect(popOf(b, [x], at + HOUR)).toBeUndefined();
  });

  it('возвращает отложенное, когда срок подошёл', () => {
    const y = n('stale:p1');
    const s = snoozeFor(syncBox(start, [y], ['p1'], NOW), y, NOW + HOUR, NOW);
    expect(popOf(s, [y], NOW + HOUR)?.notice.key).toBe('stale:p1');
    expect(popOf(s, [y], NOW + 3 * HOUR)).toBeUndefined();
  });

  it('молчит в тихие часы, в том числе через полночь, а список работает', () => {
    const q = { on: true, from: '21:00', to: '08:00' };
    const h = (hh: number, mm = 0) => new Date(2026, 11, 30, hh, mm).getTime();
    expect([h(20, 59), h(21), h(23), h(3), h(7, 59), h(8)].map(t => inQuiet(q, t))).toEqual([false, true, true, true, true, false]);
    expect(inQuiet({ ...q, on: false }, h(23))).toBe(false);
    expect(inQuiet({ on: true, from: '13:00', to: '14:00' }, h(13, 30))).toBe(true);
    const night = n('date:n', { day: '2026-12-30', at: h(22) });
    const box = syncBox(start, [night], ['p1'], h(20));
    expect(popOf(box, [night], h(21, 10))).toBeUndefined();
    expect(arrange(box, [night], h(21, 10)).count).toBe(1);
  });
});

describe('хранение', () => {
  it('чистит чужие и повреждённые данные', () => {
    expect(normBox(null)).toEqual(EMPTY_BOX);
    const b = normBox({ seen: { 'date:a': { at: 5, read: ['x', 1] }, bad: 4 }, snooze: { 'date:a': { till: 'x' }, 'date:b': { till: 9, parts: ['q'] } }, off: ['date', 'danger', 'nope'], quiet: { on: false, from: '25:00', to: '07:00' }, known: ['p1', 2], base: ['k'], pop: { a: 1, b: 'x' } });
    expect(b).toEqual({ seen: { 'date:a': { at: 5, read: ['x'] } }, snooze: { 'date:b': { till: 9, parts: ['q'] } }, off: ['date'], quiet: { on: false, from: '21:00', to: '07:00' }, known: ['p1'], base: ['k'], pop: { a: 1 } });
  });
});
