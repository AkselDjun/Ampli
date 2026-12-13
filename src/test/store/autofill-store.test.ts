import { describe, expect, it } from 'vitest';
import { cur, init, reducer } from '../../store/reducer';
import type { Action, State } from '../../store/reducer';
import { blank } from '../../core/templates';
import { newProject } from '../../core/project';
import { mkLine } from '../../core/templates';
import { GEN_NAME } from '../../core/gensock';

const run = (s: State, ...as: Action[]): State => as.reduce(reducer, s);

const mk = (): State => {
  const kitchen = { ...mkLine('Розетки', 'socket', 9, []), id: 'k', zone: 'Кухня' };
  const bath = { ...mkLine('Розетки', 'socket', 6, []), id: 'b', zone: 'Ванная', wet: true };
  const p = { ...newProject(blank(), 'Тест'), lines: [kitchen, bath] };
  return { ...init({ cur: p.id, list: [p] }), sel: 'k' };
};

const added = (s: State) => {
  const lines = cur(s).lines;
  return lines[lines.length - 1];
};

describe('new group starts from the selected room', () => {
  it('takes the room and length of the selected group', () => {
    const l = added(run(mk(), { t: 'addLine', type: 'socket' }));
    expect(l.zone).toBe('Кухня');
    expect(l.len).toBe(9);
  });
  it('keeps the wet mark of a wet room', () => {
    const l = added(run(mk(), { t: 'select', id: 'b' }, { t: 'addLine', type: 'light' }));
    expect(l.zone).toBe('Ванная');
    expect(l.wet).toBe(true);
    expect(l.len).toBe(15);
  });
  it('puts general sockets in the selected room', () => {
    const l = added(run(mk(), { t: 'addLine', type: 'general' }));
    expect(l.name).toBe(GEN_NAME);
    expect(l.zone).toBe('Кухня');
  });
  it('starts with no room when nothing is selected', () => {
    const s0 = { ...mk(), sel: null };
    const l = added(run(s0, { t: 'addLine', type: 'socket' }));
    expect(l.zone).toBeUndefined();
    expect(l.len).toBe(15);
  });
});

describe('group takes the name of its only big appliance', () => {
  it('renames on adding from the catalog', () => {
    const s = run(mk(), { t: 'addLine', type: 'socket' });
    const id = added(s).id;
    const l = added(run(s, { t: 'addApp', line: id, name: 'Водонагреватель', w: 2000 }));
    expect(l.name).toBe('Водонагреватель');
    expect(l.type).toBe('power');
  });
  it('renames on quick text input', () => {
    const s = run(mk(), { t: 'addLine', type: 'socket' });
    const id = added(s).id;
    const l = added(run(s, { t: 'addApps', line: id, apps: [{ name: 'Посудомоечная машина', w: 2000, n: 1 }] }));
    expect(l.name).toBe('Посудомоечная машина');
  });
  it('does not rename a group with a second appliance', () => {
    const s = run(mk(), { t: 'addApp', line: 'k', name: 'Чайник', w: 2200 }, { t: 'addApp', line: 'k', name: 'Посудомоечная машина', w: 2000 });
    const l = cur(s).lines.find(x => x.id === 'k');
    expect(l?.name).toBe('Розетки');
    expect(l?.type).toBe('socket');
  });
  it('does not rename when an empty row is added', () => {
    const s = run(mk(), { t: 'addApp', line: 'k' });
    expect(cur(s).lines.find(x => x.id === 'k')?.name).toBe('Розетки');
  });
});
