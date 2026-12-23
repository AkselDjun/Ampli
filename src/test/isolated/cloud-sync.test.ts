import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'demo-ampli.firebaseapp.com');

import { createEngine, sinceBefore } from '../../cloud/engine';
import type { Engine } from '../../cloud/engine';
import type { CloudAsk, CloudReply } from '../../cloud/protocol';
import { CloudError, projectOf, pull, push, wipe } from '../../cloud/rest';
import { freshCloud } from '../../core/cloudtypes';
import { newest } from '../../store/shelf';
import type { Shelf } from '../../store/shelf';
import type { CloudState } from '../../core/cloudtypes';
import { SCHEMA } from '../../core/migrate';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import type { Project } from '../../core/types';
import type { CloudView } from '../../store/cloudstate';
import { reducer } from '../../store/reducer';
import type { State } from '../../store/reducer';
import { fakeFirestore, fetchFrom } from '../firestore';
import type { FakeFirestore } from '../firestore';

const WHO = { uid: 'u1', token: 'u1' };
let db: FakeFirestore;
let time = 1000;

const make = (id: string, name = id): Project => ({ ...newProject(blank(), name), id, updated: ++time, sample: false });

interface Device { who: string | null; own: { uid: string; ids: string[] }; shelf: Map<string, Shelf>; e: Engine; state: State; cloud: CloudState | null; view: Partial<CloudView>; clash: string[]; before: ((m: CloudAsk) => CloudReply | undefined) | null; after: ((m: CloudAsk) => CloudReply | undefined) | null; act: (a: Parameters<typeof reducer>[1]) => void; names: () => string[] }

const device = (list: Project[]): Device => {
  const d = { state: { list, cur: list[0].id, sel: null }, cloud: freshCloud('u1'), who: 'u1', own: { uid: '', ids: [] }, shelf: new Map(), view: {}, clash: [], before: null, after: null } as unknown as Device;
  d.act = a => {
    const next = reducer(d.state, a);
    if (next === d.state) return;
    d.state = next;
    d.e.list(next.list, next.sync);
  };
  d.names = () => d.state.list.map(p => p.name).sort();
  d.e = createEngine({
    port: {
      ask: async m => {
        const early = d.before?.(m);
        if (early) return early;
        try {
          if (m.do === 'who') return { ok: true, value: d.who === null ? null : { id: d.who, email: d.who + '@mail.by', name: '', phone: '' } };
          if (m.do === 'leave') return { ok: true, value: 'ok' };
          if (m.do !== 'pull' && m.do !== 'push') return { ok: false, code: 'failed' };
          const value = m.do === 'pull' ? await pull({ token: 'u1', uid: m.uid }, m.since) : await push({ ...WHO, uid: m.uid }, m.item);
          return d.after?.(m) ?? { ok: true, value };
        } catch (e) {
          return { ok: false, code: e instanceof CloudError ? e.code : 'failed' };
        }
      },
      close: () => undefined
    },
    read: () => d.cloud,
    save: s => { d.cloud = s; },
    apply: (n, from, next) => { queueMicrotask(() => d.act({ t: 'sync', n, from, list: next })); },
    empty: () => make('new', 'Новый проект'),
    sample: () => ({ ...make('sample', 'Пример'), sample: true }),
    me: () => undefined,
    own: { read: uid => (d.own.uid === uid ? d.own.ids : []), save: (uid, ids) => { d.own = { uid, ids }; } },
    shelf: {
      get: async uid => d.shelf.get(uid) ?? null,
      put: async (uid, s) => { d.shelf.set(uid, { state: s.state ?? d.shelf.get(uid)?.state ?? null, list: newest(s.list, d.shelf.get(uid)?.list ?? []) }); },
      drop: async uid => { d.shelf.delete(uid); }
    },
    view: v => { d.view = { ...d.view, ...v }; },
    clash: names => { d.clash.push(...names); },
    now: () => 7
  });
  d.e.list(list, undefined);
  return d;
};

const rename = (d: Device, id: string, value: string) => d.act({ t: 'meta', id, field: 'name', value });

beforeEach(() => {
  db = fakeFirestore();
  vi.stubGlobal('fetch', vi.fn(fetchFrom(db)));
});
afterEach(() => vi.unstubAllGlobals());

describe('two devices', () => {
  it('opens the projects of the account instead of the example', async () => {
    const a = device([make('a', 'Дом')]);
    await a.e.run();
    expect(a.view).toMatchObject({ phase: 'ok', at: 7 });
    const b = device([{ ...make('s', 'Пример'), sample: true }]);
    await b.e.run();
    expect(b.names()).toEqual(['Дом']);
    expect(b.state.cur).toBe('a');
    rename(b, 'a', 'Дом 2');
    await b.e.run();
    await a.e.run();
    expect(a.names()).toEqual(['Дом 2']);
    expect(a.clash).toEqual([]);
  });

  it('keeps both versions after edits without a connection', async () => {
    const a = device([make('a', 'Дом')]);
    await a.e.run();
    const b = device([{ ...make('s'), sample: true }]);
    await b.e.run();
    rename(a, 'a', 'Дом A');
    rename(b, 'a', 'Дом B');
    await a.e.run();
    await b.e.run();
    await a.e.run();
    expect(b.clash).toHaveLength(1);
    expect(a.names()).toHaveLength(2);
    expect(a.names()).toEqual(b.names());
  });

  it('deletes on the other device and replaces an empty list', async () => {
    const a = device([make('a', 'Дом'), make('b', 'Дача')]);
    await a.e.run();
    const b = device([{ ...make('s'), sample: true }]);
    await b.e.run();
    a.act({ t: 'delProject', id: 'a' });
    expect(a.cloud?.del).toEqual(['a']);
    await a.e.run();
    expect(a.cloud?.del).toEqual([]);
    await b.e.run();
    expect(b.names()).toEqual(['Дача']);
    a.act({ t: 'delProject', id: 'b' });
    a.act({ t: 'delProject', id: a.state.cur });
    await a.e.run();
    db.docs.forEach((d, k) => { if (!d.fields.gone.booleanValue) db.docs.delete(k); });
    await b.e.run();
    expect(b.names()).toEqual(['Новый проект']);
  });

  it('does not lose an edit made while the answer was on the way', async () => {
    const a = device([make('a', 'Дом')]);
    await a.e.run();
    const b = device([{ ...make('s'), sample: true }]);
    await b.e.run();
    rename(a, 'a', 'Дом A');
    await a.e.run();
    b.after = m => {
      if (m.do === 'pull') {
        b.after = null;
        rename(b, 'a', 'Дом B');
      }
      return undefined;
    };
    await b.e.run();
    expect(b.names()).toHaveLength(2);
  });

  it('starts again when the list changes under it', async () => {
    const a = device([make('a', 'Дом')]);
    await a.e.run();
    const b = device([make('b', 'Дача')]);
    let first = true;
    b.after = m => {
      if (m.do === 'pull' && first) {
        first = false;
        queueMicrotask(() => queueMicrotask(() => queueMicrotask(() => rename(b, 'b', 'Дача 2'))));
      }
      return undefined;
    };
    await b.e.run();
    await b.e.run();
    expect(b.names()).toEqual(['Дача 2', 'Дом']);
    expect(b.clash).toEqual([]);
  });

  it('recognises its own change after a lost answer', async () => {
    const a = device([make('a', 'Дом')]);
    a.after = m => (m.do === 'push' ? { ok: false, code: 'offline' } : undefined);
    await a.e.run();
    expect(a.view.phase).toBe('offline');
    a.after = null;
    rename(a, 'a', 'Дом 2');
    await a.e.run();
    expect(a.names()).toEqual(['Дом 2']);
    expect(a.clash).toEqual([]);
  });

  it('tries again when the project changed between reading and sending', async () => {
    const a = device([make('a', 'Дом')]);
    await a.e.run();
    const b = device([{ ...make('s'), sample: true }]);
    await b.e.run();
    rename(a, 'a', 'Дом A');
    b.before = m => {
      if (m.do !== 'push') return undefined;
      b.before = null;
      return { ok: true, value: 'stale' };
    };
    rename(b, 'a', 'Дом B');
    await b.e.run();
    expect(b.view.phase).toBe('ok');
    await a.e.run();
    expect(a.names()).toHaveLength(2);
  });

  it('brings back a project lost from the device', async () => {
    const a = device([make('a', 'Дом'), make('b', 'Дача')]);
    await a.e.run();
    const again = device([a.state.list[0]]);
    again.cloud = a.cloud;
    await again.e.run();
    expect(again.names()).toEqual(['Дача', 'Дом']);
  });
});

describe('signing in on one device', () => {
  const kept = (uid: string) => [...db.docs].filter(([k]) => k.includes('/' + uid + '/')).length;

  it('takes everything made before the account and keeps it on the other device', async () => {
    const a = device([make('a', 'Дом'), make('b', 'Дача')]);
    a.cloud = null;
    await a.e.run();
    expect(a.cloud).toMatchObject({ uid: 'u1', away: [] });
    const b = device([{ ...make('s'), sample: true }]);
    b.cloud = null;
    await b.e.run();
    expect(b.names()).toEqual(['Дача', 'Дом']);
  });

  it('never mixes the projects of two accounts and brings them back', async () => {
    const a = device([make('a', 'Дом')]);
    await a.e.run();
    rename(a, 'a', 'Дом 2');
    a.who = 'u2';
    await a.e.run();
    expect(a.names()).toEqual(['Пример']);
    expect(kept('u2')).toBe(0);
    a.act({ t: 'addProject', content: blank(), name: 'Склад' });
    await a.e.run();
    expect(kept('u2')).toBe(1);
    a.who = 'u1';
    await a.e.run();
    expect(a.names()).toEqual(['Дом 2']);
    expect(kept('u1')).toBe(1);
    const b = device([{ ...make('s'), sample: true }]);
    await b.e.run();
    expect(b.names()).toEqual(['Дом 2']);
  });

  it('gives projects without an owner to the next account', async () => {
    const a = device([make('a', 'Дом'), make('free', 'Гараж')]);
    a.cloud = { ...freshCloud('u1'), base: { a: 1 } };
    a.who = 'u2';
    await a.e.run();
    expect(a.names()).toEqual(['Гараж']);
    expect(a.shelf.get('u1')?.list.map(p => p.name)).toEqual(['Дом']);
  });

  it('finishes a switch that was cut short, even for a third person', async () => {
    const a = device([make('a', 'Дом')]);
    a.cloud = { ...freshCloud('u2'), away: [{ uid: 'u1', ids: ['a'] }] };
    a.who = 'u3';
    await a.e.run();
    expect(a.names()).toEqual(['Пример']);
    expect(a.shelf.get('u1')?.list.map(p => p.name)).toEqual(['Дом']);
    expect(a.cloud).toMatchObject({ uid: 'u3', away: [] });
    expect(db.docs.size).toBe(0);
  });
});

describe('trouble', () => {
  it.each([
    [{ status: 401, json: {} }, 'signed-out'],
    [{ status: 403, json: {} }, 'error'],
    [{ status: 503, json: [{ error: {} }] }, 'error']
  ])('shows the reason for %o', async (fail, phase) => {
    const a = device([make('a')]);
    db.fail = fail;
    await a.e.run();
    expect(a.view.phase).toBe(phase);
  });

  it('sends the rest when one project is refused', async () => {
    const a = device([make('a'), make('b')]);
    a.before = m => (m.do === 'push' && m.item.id === 'a' ? { ok: false, code: 'failed' } : undefined);
    await a.e.run();
    expect(a.view.phase).toBe('error');
    expect(Object.keys(a.cloud?.base ?? {})).toEqual(['b']);
  });

  it('waits for an update of the application', async () => {
    const a = device([make('a', 'Дом')]);
    await a.e.run();
    const [doc] = db.docs.values();
    doc.fields.data.stringValue = JSON.stringify({ ...a.state.list[0], schema: SCHEMA + 1 });
    doc.fields.updated.integerValue = String(++time);
    a.cloud = { ...(a.cloud as CloudState), since: '' };
    await a.e.run();
    expect(a.view.held).toBe(1);
    expect(a.cloud?.since).toBe('');
    expect(a.names()).toEqual(['Дом']);
  });

  it('does nothing without a signed-in person or after it was stopped', async () => {
    const a = device([make('a')]);
    a.who = null;
    await a.e.run();
    expect(a.view.phase).toBe('signed-out');
    expect(db.docs.size).toBe(0);
    a.who = 'u1';
    a.view = {};
    a.e.stop();
    await a.e.run();
    expect(db.docs.size).toBe(0);
    expect(a.view.phase).toBe('busy');
  });

  it('runs once more when asked during a run', async () => {
    const a = device([make('a', 'Дом')]);
    const one = a.e.run();
    rename(a, 'a', 'Дом 2');
    void a.e.run();
    await one;
    expect([...db.docs.values()][0].fields.data.stringValue).toContain('Дом 2');
  });
});

describe('Firestore requests', () => {
  it('reads page by page and keeps strange ids apart', async () => {
    for (let i = 0; i < 101; i++) await push(WHO, { id: 'дом/' + i, updated: 5, gone: false, data: '{}', base: null });
    const { docs, at } = await pull(WHO, '');
    expect(new Set(docs.map(d => d.id)).size).toBe(101);
    expect(docs[0]).toEqual({ id: 'дом/0', updated: 5, gone: false, data: '{}' });
    expect((await pull(WHO, at)).docs).toEqual([]);
    expect((await pull({ ...WHO, uid: 'u2' }, '')).docs).toEqual([]);
  });

  it('never overwrites a version it has not seen', async () => {
    const item = { id: 'a', updated: 5, gone: false, data: '{}', base: null };
    await expect(push(WHO, item)).resolves.toBe('ok');
    await expect(push(WHO, item)).resolves.toBe('ok');
    await expect(push(WHO, { ...item, updated: 6 })).resolves.toBe('stale');
    await expect(push(WHO, { ...item, updated: 6, base: 5 })).resolves.toBe('ok');
  });

  it('empties the account', async () => {
    await push(WHO, { id: 'a', updated: 5, gone: false, data: '{}', base: null });
    await wipe(WHO);
    expect(db.docs.size).toBe(0);
  });

  it('names the reason of a failure', async () => {
    db.fail = { status: 403, json: { error: { details: [{ reason: 'SERVICE_DISABLED' }] } } };
    await expect(pull(WHO, '')).rejects.toMatchObject({ code: 'missing' });
    db.fail = { status: 404, json: {} };
    await expect(pull(WHO, '')).rejects.toMatchObject({ code: 'missing' });
    db.fail = { status: 400, json: {} };
    await expect(push(WHO, { id: 'a', updated: 1, gone: false, data: '', base: null })).rejects.toMatchObject({ code: 'failed' });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('net')));
    await expect(pull(WHO, '')).rejects.toMatchObject({ code: 'offline' });
    expect(projectOf('amplirb.firebaseapp.com')).toBe('amplirb');
    expect(sinceBefore('2026-12-22T12:01:00Z')).toBe('2026-12-22T12:00:00.000Z');
  });
});
