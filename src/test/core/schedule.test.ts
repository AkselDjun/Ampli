import { describe, expect, it } from 'vitest';
import type { Project } from '../../core/types';
import type { Visit } from '../../core/visits';
import { VISIT_MAX, normVisits } from '../../core/visits';
import { allSlots, dayWord, pickedIcs, schedule, slotsOf, visitTitle } from '../../core/schedule';
import { sampleProject } from '../../core/project';

const NOW = new Date(2026, 11, 29, 15, 0).getTime();
const v = (id: string, day: string, more: Partial<Visit> = {}): Visit => ({ id, kind: 'measure', day, ...more });
const p = (id: string, more: Partial<Project>): Project => ({ ...sampleProject(), id, name: 'Объект ' + id, address: 'Минск, ул. Ленина, ' + id, sample: false, ...more });
const flat = (s: string) => s.replace(/\r\n /g, '');
const keys = (xs: { key: string }[]) => xs.map(x => x.key);

describe('даты объекта из хранилища', () => {
  it('оставляет верные записи и чистит остальное', () => {
    expect(normVisits([
      { id: 'a', kind: 'own', day: '2026-12-30', time: '09:30', name: ' Привезти щит ', note: ' код 12 ', done: true, extra: 1 },
      { id: 'b', kind: 'measure', day: '2026-12-30', time: '25:00', name: 'лишнее' },
      { id: 'c', kind: 'bad', day: '2026-12-30' },
      { id: 'd', kind: 'rough', day: '2026-02-31' },
      { id: 'a', kind: 'rough', day: '2026-12-30' },
      null
    ])).toEqual([
      { id: 'a', kind: 'own', day: '2026-12-30', time: '09:30', name: 'Привезти щит', note: 'код 12', done: true },
      { id: 'b', kind: 'measure', day: '2026-12-30' }
    ]);
    expect(normVisits([])).toBeUndefined();
    expect(normVisits('x')).toBeUndefined();
    expect(normVisits(Array.from({ length: 30 }, (_, i) => v('v' + i, '2026-12-30')))).toHaveLength(VISIT_MAX);
  });

  it('называет событие по виду, а своё по названию', () => {
    expect(visitTitle({ kind: 'panel' })).toBe('Сборка щитка');
    expect(visitTitle({ kind: 'own', name: 'Привезти щит' })).toBe('Привезти щит');
    expect(visitTitle({ kind: 'own' })).toBe('Своё напоминание');
  });
});

describe('сроки по объектам', () => {
  it('раскладывает по просроченным, сегодня, семи дням и позже', () => {
    const s = schedule([p('1', { visits: [v('late', '2026-12-28'), v('now', '2026-12-29', { time: '08:00' }), v('w1', '2026-12-30'), v('w7', '2027-01-05'), v('l8', '2027-01-06')] })], NOW);
    expect(keys(s.late)).toEqual(['1:late']);
    expect(keys(s.today)).toEqual(['1:now']);
    expect(keys(s.week)).toEqual(['1:w1', '1:w7']);
    expect(keys(s.later)).toEqual(['1:l8']);
    expect(s.n).toBe(5);
  });

  it('ставит день без времени раньше и сортирует по часам', () => {
    const s = schedule([p('1', { visits: [v('b', '2026-12-30', { time: '14:00' }), v('c', '2026-12-30', { time: '09:00' }), v('a', '2026-12-30')] })], NOW);
    expect(keys(s.week)).toEqual(['1:a', '1:c', '1:b']);
  });

  it('не показывает выполненное, архив и примеры, у сданного только повторную проверку', () => {
    const visits = [v('a', '2026-12-30')];
    const acts = { start: '', end: '2026-01-10', warranty: 12, recheck: 1 };
    const s = schedule([
      p('1', { visits: [v('d', '2026-12-30', { done: true })] }),
      p('2', { visits, archived: 5 }),
      p('3', { visits, sample: true }),
      p('4', { visits, acts, stage: 4, pay: { plan: [{ id: 'x', name: 'Остаток', share: 100, due: '2026-12-30' }], got: [] } })
    ], NOW);
    expect(keys(allSlots(s))).toEqual(['4:recheck']);
    expect(s.later[0]).toMatchObject({ src: 'recheck', day: '2027-01-10' });
  });

  it('берёт срок неоплаченной части и пропускает оплаченную', () => {
    const got = slotsOf(p('1', { pay: { plan: [{ id: 'a', name: '', share: 30, due: '2026-12-20', fix: 100 }, { id: 'b', name: '', share: 40, due: '2026-12-25' }, { id: 'c', name: 'Остаток', share: 30 }], got: [] } }));
    expect(got.map(x => [x.key, x.title, x.day])).toEqual([['1:pay-b', 'Оплата: Часть 2', '2026-12-25']]);
  });

  it('помечает одно время на разных объектах, но не на одном и не без времени', () => {
    const s = schedule([
      p('1', { visits: [v('a', '2026-12-30', { time: '09:00' }), v('b', '2026-12-30', { time: '09:00' }), v('c', '2026-12-31')] }),
      p('2', { visits: [v('a', '2026-12-30', { time: '09:00' }), v('c', '2026-12-31'), v('d', '2026-12-30', { time: '10:00' })] })
    ], NOW);
    expect(s.week.filter(x => x.clash).map(x => [x.key, x.clash])).toEqual([['1:a', 'Объект 2'], ['1:b', 'Объект 2'], ['2:a', 'Объект 1']]);
    expect(schedule([p('1', { visits: [v('a', '2026-12-30', { time: '09:00' }), v('b', '2026-12-30', { time: '09:00' })] })], NOW).week.some(x => x.clash)).toBe(false);
  });

  it('подписывает день словами', () => {
    expect(dayWord('2026-12-29', NOW)).toBe('Сегодня');
    expect(dayWord('2026-12-30', NOW)).toBe('Завтра');
    expect(dayWord('2026-12-28', NOW)).toBe('Вчера');
    expect(dayWord('2027-01-02', NOW)).toBe('сб, 02.01.2027');
  });
});

describe('файл календаря', () => {
  const q = p('1', { visits: [v('a', '2026-12-30', { note: 'код 12, этаж; 3' }), v('b', '2026-12-31', { time: '09:30' }), v('d', '2026-12-31', { done: true })] });

  it('день без времени записан датой, поэтому не сдвигается', () => {
    const t = pickedIcs(slotsOf(q).filter(x => x.key === '1:a'), NOW);
    expect(t).toContain('DTSTART;VALUE=DATE:20261230\r\nDTEND;VALUE=DATE:20261231');
    expect(t).toContain('UID:1-a@ampli\r\n');
    expect(flat(t)).toContain('SUMMARY:Замер: Минск\\, ул. Ленина\\, 1');
    expect(flat(t)).toContain('DESCRIPTION:код 12\\, этаж\\; 3');
    expect(t).toMatch(/^BEGIN:VCALENDAR\r\n[\s\S]*END:VCALENDAR\r\n$/);
  });

  it('время записано моментом, который календарь поймёт в любом поясе', () => {
    const iso = (h: number) => new Date(2026, 11, 31, h, 30).toISOString().replace(/[-:]/g, '').replace('.000', '');
    const t = pickedIcs(slotsOf(q).filter(x => x.key === '1:b'), NOW);
    expect(t).toContain('DTSTART:' + iso(9) + '\r\nDTEND:' + iso(10));
  });

  it('весь объект одним файлом без выполненного, перенос даты обновляет ту же запись', () => {
    const t = pickedIcs(slotsOf(q), NOW);
    expect(t.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(t.match(/BEGIN:VCALENDAR/g)).toHaveLength(1);
    const moved = pickedIcs(slotsOf({ ...q, visits: [v('a', '2027-01-04')] }), NOW + 60_000);
    expect(moved).toContain('UID:1-a@ampli');
    const seq = (s: string) => Number(/SEQUENCE:(\d+)/.exec(s)?.[1]);
    expect(seq(moved)).toBeGreaterThan(seq(t));
    for (const line of t.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });

  it('повторная проверка сохраняет прежний номер записи', () => {
    const r = p('9', { acts: { start: '', end: '2026-01-10', warranty: 12, recheck: 1 } });
    expect(pickedIcs(slotsOf(r), NOW)).toContain('UID:9-recheck@ampli');
  });
});
