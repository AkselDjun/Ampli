import { describe, expect, it } from 'vitest';
import { MAX_APPS, MAX_LINES, MAX_PROJECTS, MAX_ROOMS } from '../../core/limits';
import { newProject, normProject } from '../../core/project';
import { blank, mkLine } from '../../core/templates';
import type { Project } from '../../core/types';
import { reducer } from '../../store/reducer';
import type { State } from '../../store/reducer';

const withLines = (n: number): Project => newProject({ ...blank(), lines: Array.from({ length: n }, (_, i) => mkLine('Группа ' + i, 'socket', 5, [])) }, 'Большой');
const state = (p: Project, list = [p]): State => ({ cur: p.id, list, sel: p.lines[0]?.id ?? null });

describe('list limits', () => {
  it('refuses a group that a reload would drop', () => {
    const s = state(withLines(MAX_LINES - 1));
    const full = reducer(s, { t: 'addLine', type: 'socket' });
    expect(full.list[0].lines).toHaveLength(MAX_LINES);
    expect(normProject(JSON.parse(JSON.stringify(full.list[0])))?.lines).toHaveLength(MAX_LINES);
    const over = reducer(full, { t: 'addLine', type: 'socket' });
    expect(over.list).toBe(full.list);
    expect(over.sel).toBe(full.sel);
    expect(over.full).toEqual({ what: 'lines', n: 1 });
    expect(reducer(over, { t: 'addLine', type: 'light' }).full).toEqual({ what: 'lines', n: 2 });
  });

  it('still lets the user edit and delete in a full project', () => {
    const s = state(withLines(MAX_LINES));
    const id = s.list[0].lines[3].id;
    expect(reducer(s, { t: 'lineField', id, field: 'name', value: 'Кухня' }).list[0].lines[3].name).toBe('Кухня');
    expect(reducer(s, { t: 'delLine', id }).list[0].lines).toHaveLength(MAX_LINES - 1);
  });

  it('refuses extra appliances, rooms and projects', () => {
    const p = newProject({ ...blank(), lines: [mkLine('Розетки', 'socket', 5, Array.from({ length: MAX_APPS }, (_, i): [string, number, number] => ['Прибор ' + i, 10, 1]))] }, 'Приборы');
    expect(reducer(state(p), { t: 'addApp', line: p.lines[0].id }).full?.what).toBe('apps');
    const rooms = { ...newProject(blank(), 'Комнаты'), rooms: Array.from({ length: MAX_ROOMS }, (_, i) => ({ id: 'r' + i, name: 'Комната ' + i, apps: [] })) };
    expect(reducer(state(rooms), { t: 'roomAdd', room: { id: 'x', name: 'Ещё одна', apps: [] } }).full?.what).toBe('rooms');
    const list = Array.from({ length: MAX_PROJECTS }, (_, i) => newProject(blank(), 'П' + i));
    const over = reducer(state(list[0], list), { t: 'addProject', content: blank(), name: 'Ещё' });
    expect(over.full?.what).toBe('projects');
    expect(over.cur).toBe(list[0].id);
  });
});
