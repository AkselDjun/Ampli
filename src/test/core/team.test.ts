import { describe, expect, it } from 'vitest';
import { newProject, normProject } from '../../core/project';
import { sample } from '../../core/templates';
import type { Project } from '../../core/types';
import { fullProject } from '../integration/full';
import { MARKS_MAX, TASKS_MAX, normTeam } from '../../core/team';
import { crewStats, journal, mayMark, tasksOf, teamCopy, teamMark, valuesOf } from '../../core/teamwork';

const flat = (over: Partial<Project> = {}): Project => ({ ...newProject({ ...sample(), sample: false, address: 'Минск, Мира 5', client: 'Петров Пётр' }, 'Квартира'), ...over });

describe('team data of a project', () => {
  it('keeps people, tasks, questions and marks', () => {
    const team = {
      who: ['u2', 'u3'],
      names: { u2: 'Иван', u3: 'Пётр' },
      note: 'Ключи у консьержа',
      tasks: [{ id: 't1', text: 'Собрать щиток', who: 'u2', due: '2026-12-28', kind: 'build' as const }],
      says: [{ id: 's1', by: 'u2', at: 5, text: 'Нет кабеля 3×6' }],
      marks: { 'task:t1': { v: 'done', at: 7, by: 'u2' } }
    };
    expect(normTeam(team)).toEqual(team);
    expect(normProject({ ...flat(), team }, true)?.team).toEqual(team);
  });

  it('drops broken values and stays within the limits', () => {
    expect(normTeam(null)).toBeUndefined();
    expect(normTeam({ names: {} })).toBeUndefined();
    const t = normTeam({
      who: ['u2', 5, 'u2', ''],
      names: { u2: 7 },
      note: 3,
      tasks: [...Array.from({ length: TASKS_MAX + 5 }, (_, i) => ({ id: 't' + i, text: 'Дело ' + i })), { id: 'x' }],
      says: [{ id: 's' }],
      marks: { a: { v: 1, at: 2, by: 'u2' }, b: { v: 'ok', at: 'x', by: 'u2' }, c: { v: 'ok', at: 3, by: 'u2' } }
    });
    expect(t?.who).toEqual(['u2']);
    expect(t?.names).toEqual({});
    expect(t?.note).toBeUndefined();
    expect(t?.tasks).toHaveLength(TASKS_MAX);
    expect(t?.says).toBeUndefined();
    expect(t?.marks).toEqual({ c: { v: 'ok', at: 3, by: 'u2' } });
  });

  it('keeps the newest marks when there are too many', () => {
    const marks = Object.fromEntries(Array.from({ length: MARKS_MAX + 10 }, (_, i) => ['task:' + i, { v: 'done', at: i + 1, by: '' }]));
    const left = Object.keys(normTeam({ who: [], marks })?.marks ?? {});
    expect(left).toHaveLength(MARKS_MAX);
    expect(left).toContain('task:' + (MARKS_MAX + 9));
    expect(left).not.toContain('task:0');
  });

  it('does not follow the project into a file for others, a link or a copy', () => {
    const p = flat({ team: { who: ['u2'], names: {} } });
    expect(normProject(p)?.team).toBeUndefined();
    expect(newProject(p, 'Копия').team).toBeUndefined();
  });
});

describe('what the crew receives', () => {
  it('leaves out money, the client, signatures and links', () => {
    const p = fullProject();
    const text = JSON.stringify(teamCopy(p));
    const copy = teamCopy(p) as unknown as Record<string, unknown>;
    expect(Object.keys(copy).sort()).toEqual(['address', 'cfg', 'checks', 'created', 'floor', 'id', 'lines', 'name', 'proto', 'schema', 'team', 'updated', 'walk', 'weak']);
    expect(text).not.toContain('data:image');
    expect(text).not.toContain(p.client);
    expect(copy.address).toBe(p.address);
  });

  it('opens as the same panel with the same groups', () => {
    const p = flat({ team: { who: ['u2'], names: { u2: 'Иван' }, note: 'Код 25' } });
    const back = normProject(JSON.parse(JSON.stringify(teamCopy(p))), true);
    expect(back?.lines.map(l => l.id)).toEqual(p.lines.map(l => l.id));
    expect(back?.cfg).toEqual(p.cfg);
    expect(back?.team?.note).toBe('Код 25');
    expect(back?.client).toBe('');
  });

  it('keeps the signature of the walk with the owner', () => {
    const p = flat({ walk: { checks: { tags: true }, signs: { client: 'data:image/png;base64,AAAA' } } });
    expect(teamCopy(p).walk).toEqual({ checks: { tags: true } });
  });
});

describe('roles', () => {
  it('lets an installer mark the walk and a tester enter measurements', () => {
    expect(mayMark('work', 'walk:a:0:розетка')).toBe(true);
    expect(mayMark('work', 'pre:tags')).toBe(true);
    expect(mayMark('work', 'add:Розетка')).toBe(true);
    expect(mayMark('work', 'meas:a:zs')).toBe(false);
    expect(mayMark('work', 'check:marks')).toBe(false);
    expect(mayMark('meas', 'meas:a:zs')).toBe(true);
    expect(mayMark('meas', 'check:marks')).toBe(true);
    expect(mayMark('meas', 'proto:device')).toBe(true);
    expect(mayMark('meas', 'walk:a:0:розетка')).toBe(false);
    for (const k of ['meas:a:zs', 'walk:a:0:x', 'task:t', 'say:s']) expect(mayMark('both', k), k).toBe(true);
    for (const r of ['work', 'meas', 'both'] as const) {
      expect(mayMark(r, 'task:t1')).toBe(true);
      expect(mayMark(r, 'say:s1')).toBe(true);
      expect(mayMark(r, 'cfg:ko')).toBe(false);
      expect(mayMark(r, 'constructor')).toBe(false);
    }
  });
});

describe('values that can be marked', () => {
  it('lists measurements, the walk, the checklist and the protocol', () => {
    const p = flat();
    const id = p.lines[0].id;
    const q: Project = {
      ...p,
      lines: p.lines.map((l, i) => (i ? l : { ...l, meas: { zs: 0.42, ins: '' } })),
      walk: { pts: { [id + ':0:лампа']: { s: 'move', note: 'левее' }, [id + ':1:лампа']: { s: 'ok' } }, adds: ['Розетка у дивана'], checks: { tags: true, ins: false } },
      checks: { marks: true, pe: false },
      proto: { date: '2026-12-23', device: '', by: '' }
    };
    expect(valuesOf(q)).toEqual({
      ['meas:' + id + ':zs']: '0.42',
      ['walk:' + id + ':0:лампа']: 'move:левее',
      ['walk:' + id + ':1:лампа']: 'ok',
      'add:Розетка у дивана': '1',
      'pre:tags': '1',
      'check:marks': '1',
      'proto:date': '2026-12-23'
    });
  });
});

describe('tasks', () => {
  const team = {
    who: ['u2'],
    names: { u2: 'Иван' },
    tasks: [
      { id: 'a', text: 'Собрать щиток', who: 'u2', due: '2026-12-20' },
      { id: 'b', text: 'Подписать кабели' },
      { id: 'c', text: 'Замеры', who: 'u3', due: '2026-12-30' }
    ],
    says: [{ id: 's1', by: 'u2', at: 5, text: 'Нет кабеля' }, { id: 's2', by: 'u2', at: 6, text: 'Где ключи?', re: 'У соседа' }],
    marks: { 'task:b': { v: 'done', at: 9, by: 'u2' }, 'task:c': { v: '', at: 8, by: 'u3' } }
  };

  it('puts open tasks first, then by date, and marks the late ones', () => {
    const list = tasksOf(flat({ team }), '2026-12-23');
    expect(list.map(t => t.id)).toEqual(['a', 'c', 'b']);
    expect(list.map(t => t.late)).toEqual([true, false, false]);
    expect(list.map(t => t.done)).toEqual([false, false, true]);
    expect(list[2]).toMatchObject({ by: 'u2', at: 9 });
    expect(list[1].by).toBeUndefined();
  });

  it('counts tasks, points, measurements and the checklist', () => {
    const p = flat({ team, checks: { marks: true } });
    const lit = { ...p, lines: p.lines.map((l, i) => (i ? l : { ...l, meas: { zs: 0.4 } })) };
    const s = crewStats(lit, '2026-12-23');
    expect(s.tasks).toEqual({ done: 1, total: 3, late: 1 });
    expect(s.says).toBe(1);
    expect(s.meas.done).toBe(1);
    expect(s.meas.total).toBeGreaterThan(5);
    expect(s.walk.total).toBeGreaterThan(5);
    expect(s.check.done).toBe(1);
  });
});

describe('a new mark', () => {
  it('is always later than the one it replaces, even when the clock is behind', () => {
    expect(teamMark('ok', undefined, 100)).toEqual({ v: 'ok', at: 100 });
    expect(teamMark('ok', { v: '', at: 500, by: 'u3' }, 100)).toEqual({ v: 'ok', at: 501 });
  });
});

describe('journal', () => {
  it('says who did what in words and joins marks of one kind', () => {
    const p = flat();
    const [a, b] = p.lines;
    const at = Date.parse('2026-12-23T10:00:00Z');
    const q = flat({
      lines: p.lines,
      team: {
        who: ['u2'],
        names: { u2: 'Иван', '': 'Сергей' },
        tasks: [{ id: 't1', text: 'Собрать щиток' }],
        marks: {
          ['meas:' + a.id + ':zs']: { v: '0.42', at: at + 1000, by: 'u2' },
          ['meas:' + a.id + ':ins']: { v: '200', at: at + 2000, by: 'u2' },
          ['walk:' + a.id + ':0:x']: { v: 'ok', at: at - 10_000, by: 'u2' },
          ['walk:' + b.id + ':0:x']: { v: 'move:левее', at: at - 9000, by: 'u2' },
          'task:t1': { v: 'done', at: at + 60_000, by: '' },
          'say:s1': { v: 'Нет кабеля', at: at + 90_000, by: 'u2' },
          'meas:gone:zs': { v: '1', at: at + 95_000, by: 'u2' }
        }
      }
    });
    const list = journal(q, 10);
    expect(list.map(x => x.who)).toEqual(['Иван', 'Сергей', 'Иван', 'Иван']);
    expect(list.map(x => x.text)).toEqual([
      'Вопрос: Нет кабеля',
      'Задача сделана: Собрать щиток',
      'Замеры 01 ' + a.name + ': петля 0,42 Ом, изоляция 200 МОм',
      'Обход: отмечено точек 2'
    ]);
    expect(journal(q, 2)).toHaveLength(2);
  });
});
