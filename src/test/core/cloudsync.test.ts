import { describe, expect, it } from 'vitest';
import { applyCloud, dropLost, noteDeleted, planPull, planPush } from '../../core/cloudsync';
import { freshCloud, normCloud } from '../../core/cloudtypes';
import type { CloudDoc, CloudState } from '../../core/cloudtypes';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import { SCHEMA } from '../../core/migrate';
import type { Project } from '../../core/types';
import { sample } from '../demo';

const make = (id: string, updated: number, name = id): Project => ({ ...newProject(blank(), name), id, updated, sample: false });
const doc = (p: Project): CloudDoc => ({ id: p.id, updated: p.updated, gone: false, data: JSON.stringify(p) });
const state = (o: Partial<CloudState> = {}): CloudState => ({ ...freshCloud('u'), ...o });
const sync = (list: Project[], docs: CloudDoc[], from: CloudState) => {
  const plan = planPull(list, docs, from);
  return { ...plan, list: applyCloud(list, plan.put, plan.del) };
};

describe('getting projects from the account', () => {
  it('sees that a project with appliances is the same on both devices', () => {
    const p = { ...newProject({ ...sample(), sample: false }, 'Квартира'), updated: 5 };
    const r = sync([p], [doc(p)], state());
    expect(r.list).toEqual([p]);
    expect(r.state.base).toEqual({ [p.id]: 5 });
  });

  it('adds a project made on another device', () => {
    const r = sync([], [doc(make('a', 5))], state());
    expect(r.list.map(p => [p.id, p.updated])).toEqual([['a', 5]]);
    expect(r.state.base).toEqual({ a: 5 });
    expect(planPush(r.list, r.state).items).toEqual([]);
  });

  it('takes a newer version when nothing changed here', () => {
    const r = sync([make('a', 5, 'было')], [doc(make('a', 9, 'стало'))], state({ base: { a: 5 } }));
    expect(r.list.map(p => p.name)).toEqual(['стало']);
    expect(r.clash).toEqual([]);
  });

  it('leaves a local change alone when the account has the version it started from', () => {
    const r = sync([make('a', 9)], [doc(make('a', 5))], state({ base: { a: 5 } }));
    expect(r.put).toEqual([]);
    expect(planPush(r.list, r.state).items).toMatchObject([{ id: 'a', updated: 9, base: 5, gone: false }]);
  });

  it.each([[7, 9], [9, 7], [8, 8]])('keeps both versions when both devices changed the project (%i here, %i there)', (here, there) => {
    const r = sync([make('a', here, 'тут')], [doc(make('a', there, 'там'))], state({ base: { a: 5 } }));
    expect(r.clash).toEqual(['тут']);
    expect(r.list).toHaveLength(2);
    expect(r.list.find(p => p.id === 'a')?.name).toBe(here > there ? 'тут' : 'там');
    expect(r.list.find(p => p.id !== 'a')?.name).toBe((here > there ? 'там' : 'тут') + ' (другая версия)');
    expect(planPush(r.list, r.state).lost).toBe(false);
  });

  it('does not make a copy when both versions are equal', () => {
    const p = make('a', 7);
    const r = sync([p], [doc({ ...p, updated: 9 })], state());
    expect(r.clash).toEqual([]);
    expect(r.list.map(x => x.updated)).toEqual([9]);
  });

  it('recognises its own upload after a lost answer', () => {
    const r = sync([make('a', 9)], [doc(make('a', 7))], state({ base: { a: 5 }, sent: { a: 7 } }));
    expect(r.clash).toEqual([]);
    expect(planPush(r.list, r.state).items).toMatchObject([{ id: 'a', updated: 9, base: 7 }]);
  });

  it('does not touch a project saved by a newer version of the application', () => {
    const p = { ...make('a', 9), schema: SCHEMA + 1 };
    const r = sync([make('a', 7)], [{ id: 'a', updated: 9, gone: false, data: JSON.stringify(p) }, { id: 'b', updated: 1, gone: false, data: '{' }], state({ base: { a: 5 } }));
    expect(r.held).toEqual(['a', 'b']);
    expect(r.put).toEqual([]);
    expect(planPush([make('a', 7)], r.state, new Set(r.held)).items).toEqual([]);
  });

  it('replaces an outdated local copy without a duplicate', () => {
    const r = sync([make('a', 3, 'старое')], [doc(make('a', 5, 'новое'))], state({ base: { a: 5 } }));
    expect(r.clash).toEqual([]);
    expect(r.list.map(p => p.name)).toEqual(['новое']);
  });
});

describe('deleting', () => {
  const gone = (id: string, updated: number): CloudDoc => ({ id, updated, gone: true, data: '' });

  it('removes a project deleted on another device', () => {
    const r = sync([make('a', 5), make('b', 1)], [gone('a', 6)], state({ base: { a: 5, b: 1 } }));
    expect(r.list.map(p => p.id)).toEqual(['b']);
    expect(planPush(r.list, r.state)).toEqual({ items: [], big: [], lost: false });
  });

  it('keeps a project that was changed here after it was deleted there', () => {
    const r = sync([make('a', 9)], [gone('a', 6)], state({ base: { a: 5 } }));
    expect(r.list).toHaveLength(1);
    expect(planPush(r.list, r.state).items).toMatchObject([{ id: 'a', updated: 9, base: 6, gone: false }]);
  });

  it('sends a deletion made here', () => {
    const s = noteDeleted(state({ base: { a: 5 } }), ['a', 'x'], []);
    expect(s.del).toEqual(['a']);
    expect(planPush([], s).items).toEqual([{ id: 'a', updated: 6, gone: true, data: '', base: 5 }]);
  });

  it('brings a project back when it was changed there after it was deleted here', () => {
    const r = sync([], [doc(make('a', 9))], state({ base: { a: 5 }, del: ['a'] }));
    expect(r.list.map(p => p.id)).toEqual(['a']);
    expect(r.state.del).toEqual([]);
  });

  it('never treats a lost local copy as a deletion', () => {
    const p = planPush([], state({ base: { a: 5 } }));
    expect(p.items).toEqual([]);
    expect(p.lost).toBe(true);
    const r = sync([], [doc(make('a', 5))], state({ base: { a: 5 } }));
    expect(r.list.map(x => x.id)).toEqual(['a']);
  });

  it('never sends a version older than the one in the account', () => {
    expect(planPush([make('a', 3)], state({ base: { a: 5 } }))).toEqual({ items: [], big: [], lost: true });
  });
});

describe('sending', () => {
  it('forgets projects that are neither here nor in the account', () => {
    const s = dropLost(state({ base: { a: 1, b: 1, c: 1, d: 1 }, del: ['c'] }), [make('a', 1)], new Set(['d']));
    expect(s.base).toEqual({ a: 1, c: 1, d: 1 });
    expect(planPush([make('a', 1)], s, new Set(['d'])).lost).toBe(false);
  });

  it('skips examples and projects that are too big', () => {
    const big = make('big', 1, 'Большой');
    const img = 'data:image/png;base64,' + 'A'.repeat(1_000_000);
    const list = [{ ...make('s', 1), sample: true }, { ...big, signs: { exec: img } } as Project, make('a', 1)];
    const p = planPush(list, state());
    expect(p.items.map(i => [i.id, i.base])).toEqual([['a', null]]);
    expect(p.big).toEqual(['Большой']);
  });
});

it('reads only a well-formed saved state', () => {
  expect(normCloud(null)).toBeNull();
  expect(normCloud({ uid: '' })).toBeNull();
  expect(normCloud({ uid: 'u', base: { a: 1, b: 'x' }, del: ['a', 2] })).toEqual({ uid: 'u', since: '', base: { a: 1 }, sent: {}, del: ['a'], away: [] });
  expect(normCloud({ uid: 'u', away: [{ uid: 'x', ids: ['a', 3] }, { ids: [] }, null] })?.away).toEqual([{ uid: 'x', ids: ['a'] }]);
});
