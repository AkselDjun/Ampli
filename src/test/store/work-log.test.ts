import { describe, expect, it } from 'vitest';
import type { State } from '../../store/reducer';
import { init, reducer } from '../../store/reducer';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import { LOG_MAX } from '../../core/worklog';

const start = (): State => {
  const p = newProject(blank(), 'Дом');
  return init({ list: [p], cur: p.id });
};
const pass = { id: 'A'.repeat(22), key: 'B'.repeat(22), at: 1765000000000, mark: 'm' };

describe('журнал работ и адрес паспорта в проекте', () => {
  it('запись добавляется, удаляется и возвращается на место', () => {
    const s = reducer(reducer(start(), { t: 'logAdd', date: '2026-12-01', text: ' Заменён  автомат ' }), { t: 'logAdd', date: '2026-12-05', text: 'Протянуты клеммы' });
    const log = s.list[0].log ?? [];
    expect(log.map(e => e.text)).toEqual(['Заменён автомат', 'Протянуты клеммы']);
    const gone = reducer(s, { t: 'logDel', id: log[0].id });
    expect(gone.list[0].log).toEqual([log[1]]);
    const back = reducer(gone, { t: 'logBack', id: s.cur, entry: log[0] });
    expect(back.list[0].log).toHaveLength(2);
    expect(back.list[0].log).toContainEqual(log[0]);
    expect(reducer(back, { t: 'logBack', id: s.cur, entry: log[0] }).list[0].log).toHaveLength(2);
  });

  it('последняя удалённая запись убирает журнал из проекта', () => {
    const s = reducer(start(), { t: 'logAdd', date: '2026-12-01', text: 'Осмотр' });
    expect('log' in reducer(s, { t: 'logDel', id: s.list[0].log?.[0].id ?? '' }).list[0]).toBe(false);
  });

  it('пустая запись и запись сверх предела проект не меняют', () => {
    const empty = start();
    expect(reducer(empty, { t: 'logAdd', date: '2026-12-01', text: '  ' })).toBe(empty);
    expect(reducer(empty, { t: 'logAdd', date: '2026-02-31', text: 'Осмотр' })).toBe(empty);
    let s = empty;
    for (let i = 0; i < LOG_MAX; i++) s = reducer(s, { t: 'logAdd', date: '2026-12-01', text: 'Работа ' + i });
    expect(reducer(s, { t: 'logAdd', date: '2026-12-02', text: 'Лишняя' })).toBe(s);
  });

  it('адрес паспорта ставится любому проекту и снимается', () => {
    const s = start();
    const id = s.list[0].id;
    const on = reducer(s, { t: 'pass', id, pass });
    expect(on.list[0].pass).toEqual(pass);
    expect(on.list[0].updated).toBeGreaterThan(s.list[0].updated);
    expect('pass' in reducer(on, { t: 'pass', id }).list[0]).toBe(false);
  });
});
