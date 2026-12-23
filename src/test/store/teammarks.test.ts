import { describe, expect, it } from 'vitest';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import type { Project } from '../../core/types';
import type { TeamMark } from '../../core/team';
import { valuesOf } from '../../core/teamwork';
import { applyMarks, diffMarks, mergeCrew, newestMarks, stampOwn } from '../../store/teammarks';
import { reducer } from '../../store/reducer';
import { planPull } from '../../core/cloudsync';
import { freshCloud } from '../../core/cloudtypes';

const base = (over: Partial<Project> = {}): Project => ({ ...newProject({ ...sample(), sample: false }, 'Квартира'), stage: 2, team: { who: ['u2', 'u3'], names: { u2: 'Иван', u3: 'Пётр' }, tasks: [{ id: 't1', text: 'Собрать щиток' }] }, ...over });
const m = (v: string, at: number, by = 'u2'): TeamMark => ({ v, at, by });
const T = Date.parse('2026-12-23T10:00:00Z');

describe('marks of the crew in the project', () => {
  it('writes measurements, the walk, the checklist, the protocol, tasks and questions', () => {
    const p = base();
    const id = p.lines[0].id;
    const app = id + ':0:' + p.lines[0].apps[0].name.trim().toLowerCase();
    const q = applyMarks(p, {
      ['meas:' + id + ':zs']: m('0,42', T),
      ['walk:' + app]: m('move:левее на 20 см', T + 1),
      'pre:tags': m('1', T + 2),
      'add:Розетка у дивана': m('1', T + 3),
      'check:marks': m('1', T + 4),
      'proto:device': m('MPI-540', T + 5),
      'task:t1': m('done', T + 6),
      'say:s1': m('Нет гребёнки', T + 7)
    });
    expect(q.lines[0].meas?.zs).toBe('0,42');
    expect(q.walk?.pts?.[app]).toEqual({ s: 'move', note: 'левее на 20 см' });
    expect(q.walk?.checks?.tags).toBe(true);
    expect(q.walk?.adds).toEqual(['Розетка у дивана']);
    expect(q.checks?.marks).toBe(true);
    expect(q.proto?.device).toBe('MPI-540');
    expect(q.team?.marks?.['task:t1']).toEqual(m('done', T + 6));
    expect(q.team?.says).toEqual([{ id: 's1', by: 'u2', at: T + 7, text: 'Нет гребёнки' }]);
    expect(q.stage).toBe(3);
    expect(q.acts?.end).toBe('2026-12-23');
  });

  it('takes each mark once and keeps a later value', () => {
    const p = base();
    const key = 'meas:' + p.lines[0].id + ':zs';
    const q = applyMarks(p, { [key]: m('0.4', T) });
    expect(applyMarks(q, { [key]: m('0.4', T) })).toBe(q);
    expect(applyMarks(q, { [key]: m('9', T - 5) })).toBe(q);
    expect(applyMarks(q, { [key]: m('', T + 5) }).lines[0].meas?.zs).toBe('');
  });

  it('clears a walk point, a check and a new point', () => {
    const p = base();
    const id = p.lines[0].id;
    const app = id + ':0:' + p.lines[0].apps[0].name.trim().toLowerCase();
    const q = applyMarks(p, { ['walk:' + app]: m('ok', T), 'check:marks': m('1', T), 'add:Точка': m('1', T) });
    const r = applyMarks(q, { ['walk:' + app]: m('', T + 1), 'check:marks': m('', T + 1), 'add:Точка': m('', T + 1) });
    expect(valuesOf(r)).toEqual(valuesOf(p));
  });

  it('ignores keys that do not belong to the project', () => {
    const p = base();
    expect(applyMarks(p, { 'meas:gone:zs': m('1', T), ['meas:' + p.lines[0].id + ':name']: m('x', T), 'walk:gone:0:x': m('ok', T), 'check:drop': m('1', T), 'pre:__proto__': m('1', T), 'proto:id': m('x', T), 'cfg:ko': m('1', T), 'task:none': m('done', T) })).toBe(p);
  });

  it('does not bring back a question that the leader has closed', () => {
    const p = applyMarks(base(), { 'say:s1': m('Нет кабеля', T) });
    const closed: Project = { ...p, team: p.team && { ...p.team, says: [] } };
    expect(applyMarks(closed, { 'say:s1': m('Нет кабеля', T) })).toBe(closed);
  });
});

describe('the newest marks', () => {
  it('takes the author from the document and the role of the author', () => {
    const got = newestMarks([
      { by: 'u2', role: 'meas', marks: { 'meas:a:zs': { v: '1', at: 5 }, 'walk:a:0:x': { v: 'ok', at: 5 } } },
      { by: 'u3', role: 'both', marks: { 'meas:a:zs': { v: '2', at: 7 }, 'check:pe': { v: '1', at: 1 } } }
    ]);
    expect(got).toEqual({ 'meas:a:zs': m('2', 7, 'u3'), 'check:pe': m('1', 1, 'u3') });
  });
});

describe('marks made by hand', () => {
  it('turns an edit into marks', () => {
    const p = base();
    const s = { list: [p], cur: p.id, sel: p.lines[0].id };
    const next = reducer(reducer(s, { t: 'lineMeas', id: p.lines[0].id, field: 'zs', value: '0,5' }), { t: 'check', id: 'marks', on: true }).list[0];
    expect(diffMarks(p, next, T)).toEqual({ ['meas:' + p.lines[0].id + ':zs']: { v: '0,5', at: T }, 'check:marks': { v: '1', at: T } });
    expect(diffMarks(next, p, T)).toEqual({ ['meas:' + p.lines[0].id + ':zs']: { v: '', at: T }, 'check:marks': { v: '', at: T } });
  });

  it('remembers when the leader changed a value, so that an older mark does not win', () => {
    const p = base();
    const key = 'meas:' + p.lines[0].id + ':zs';
    const next: Project = { ...p, lines: p.lines.map((l, i) => (i ? l : { ...l, meas: { zs: 0.6 } })) };
    const own = stampOwn(p, next, T);
    expect(own.team?.marks?.[key]).toEqual(m('0.6', T, ''));
    expect(applyMarks(own, { [key]: m('0.2', T - 100) })).toBe(own);
    expect(applyMarks(own, { [key]: m('0.2', T + 100) }).lines[0].meas?.zs).toBe('0.2');
  });

  it('does not stamp what the crew has marked and projects without a crew', () => {
    const p = base();
    const q = applyMarks(p, { 'check:marks': m('1', T) });
    expect(stampOwn(p, q, T + 5)).toBe(q);
    const { team, ...bare } = p;
    void team;
    const edited = { ...bare, checks: { marks: true } };
    expect(stampOwn(bare, edited, T)).toBe(edited);
  });
});

describe('two devices of the leader', () => {
  const start = base({ updated: 100 });
  const a = { ...applyMarks(start, { 'check:marks': m('1', T), 'task:t1': m('done', T + 1) }), updated: 200 };
  const b = { ...applyMarks(applyMarks(start, { 'task:t1': m('done', T + 1) }), { 'proto:device': m('MPI', T + 2) }), updated: 210 };

  it('joins versions that differ only in marks', () => {
    const both = mergeCrew(a, b);
    expect(both?.checks?.marks).toBe(true);
    expect(both?.proto?.device).toBe('MPI');
    expect(both?.updated).toBe(211);
    expect(mergeCrew(a, { ...b, name: 'Другое имя' })).toBeNull();
    const { team, ...bare } = b;
    void team;
    expect(mergeCrew(a, bare)).toBeNull();
  });

  it('joins new points that came in a different order', () => {
    const x = applyMarks(applyMarks(start, { 'add:А': m('1', T) }), { 'add:Б': m('1', T + 1) });
    const y = applyMarks(start, { 'add:Б': m('1', T + 1) });
    expect(mergeCrew(x, y)?.walk?.adds).toEqual(['А', 'Б']);
  });

  it('does not make a second copy of the project', () => {
    const state = { ...freshCloud('lead'), base: { [start.id]: 100 } };
    const doc = { id: b.id, updated: b.updated, gone: false, data: JSON.stringify(b) };
    expect(planPull([a], [doc], state).clash).toHaveLength(1);
    const plan = planPull([a], [doc], state, mergeCrew);
    expect(plan.clash).toEqual([]);
    expect(plan.put).toHaveLength(1);
    expect(plan.put[0].updated).toBe(211);
    expect(plan.state.base[b.id]).toBe(210);
  });
});
