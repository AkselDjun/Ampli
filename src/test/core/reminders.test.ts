import { describe, expect, it } from 'vitest';
import type { Project } from '../../core/types';
import type { Visit } from '../../core/visits';
import { normVisits } from '../../core/visits';
import { doneVisit, nextDay, pickedIcs, slotsOf, visitTitle } from '../../core/schedule';
import { sampleProject } from '../../core/project';

const NOW = new Date(2026, 11, 30, 15, 0).getTime();
const own = (more: Partial<Visit> = {}): Visit => ({ id: 'a', kind: 'own', day: '2026-12-30', name: 'Привезти рамки', ...more });
const p = (visits: Visit[]): Project => ({ ...sampleProject(), id: 'p', name: 'Ленина 5', address: 'Минск', sample: false, visits });
const flat = (s: string) => s.replace(/\r\n /g, '').split('\r\n');

describe('своё напоминание в хранилище', () => {
  it('хранит помещение, группу и повтор только у своего напоминания', () => {
    expect(normVisits([own({ zone: ' Кухня ', repeat: 'month', dom: 31 })])).toEqual([own({ zone: 'Кухня', repeat: 'month', dom: 31 })]);
    expect(normVisits([own({ line: 'g3', zone: 'Кухня' })])).toEqual([own({ line: 'g3' })]);
    expect(normVisits([{ id: 'b', kind: 'measure', day: '2026-12-30', zone: 'Кухня', line: 'g3', repeat: 'week' }])).toEqual([{ id: 'b', kind: 'measure', day: '2026-12-30' }]);
  });

  it('отбрасывает неизвестный повтор и неверное число месяца', () => {
    expect(normVisits([{ ...own(), repeat: 'hour', dom: 31 }])).toEqual([own()]);
    expect(normVisits([{ ...own({ repeat: 'week' }), dom: 40 }])).toEqual([own({ repeat: 'week' })]);
  });

  it('знает закупку как отдельный вид', () => {
    expect(normVisits([{ id: 'b', kind: 'buy', day: '2026-12-30' }])).toHaveLength(1);
    expect(visitTitle({ kind: 'buy' })).toBe('Закупка');
  });
});

describe('повтор', () => {
  it('ставит ближайшую дату после сегодняшней и не копит пропущенные', () => {
    expect(nextDay('2026-12-30', 'week', '2026-12-30')).toBe('2027-01-06');
    expect(nextDay('2026-12-01', 'week', '2026-12-30')).toBe('2027-01-05');
    expect(nextDay('2027-01-02', 'week', '2026-12-30')).toBe('2027-01-09');
    expect(nextDay('2026-12-30', 'quarter', '2026-12-30')).toBe('2027-03-30');
    expect(nextDay('2028-02-29', 'year', '2028-03-01')).toBe('2029-02-28');
  });

  it('помнит последнее число месяца после короткого февраля', () => {
    expect(nextDay('2027-01-31', 'month', '2027-01-31')).toBe('2027-02-28');
    expect(nextDay('2027-02-28', 'month', '2027-02-28', 31)).toBe('2027-03-31');
  });

  it('«Выполнено» переносит повтор на следующую дату, а разовое закрывает', () => {
    expect(doneVisit(own(), NOW)).toEqual(own({ done: true }));
    expect(doneVisit(own({ day: '2026-12-31', repeat: 'month' }), NOW)).toEqual(own({ day: '2027-01-31', repeat: 'month', dom: 31 }));
    expect(doneVisit(own({ repeat: 'week' }), NOW)).toEqual(own({ day: '2027-01-06', repeat: 'week' }));
  });
});

describe('повтор в календаре телефона', () => {
  it('пишет правило повтора и местное время без сдвига', () => {
    const at = (v: Visit) => flat(pickedIcs(slotsOf(p([v])), NOW));
    const week = at(own({ time: '10:00', repeat: 'week' }));
    expect(week).toContain('RRULE:FREQ=WEEKLY');
    expect(week).toContain('DTSTART:20261230T100000');
    expect(week).toContain('DTEND:20261230T110000');
    expect(at(own({ day: '2026-12-15', repeat: 'quarter' }))).toContain('RRULE:FREQ=MONTHLY;INTERVAL=3');
    expect(at(own({ day: '2027-02-28', repeat: 'month', dom: 31 }))).toContain('RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1');
    expect(at(own({ day: '2028-02-29', repeat: 'year' }))).toContain('RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1');
    expect(at(own()).some(x => x.startsWith('RRULE'))).toBe(false);
  });

  it('называет место в событии', () => {
    const [x] = slotsOf(p([own({ zone: 'Кухня' })]));
    expect(x.place).toBe('Кухня');
    expect(flat(pickedIcs([x], NOW))).toContain('SUMMARY:Привезти рамки\\, Кухня: Минск');
  });
});
