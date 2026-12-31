import { vi } from 'vitest';
import { createEngine } from '../cloud/engine';
import type { Engine } from '../cloud/engine';
import { CloudError, codeOf, faultOf, pull, push } from '../cloud/rest';
import { freshCloud } from '../core/cloudtypes';
import type { CloudState } from '../core/cloudtypes';
import { newProject } from '../core/project';
import { blank } from '../core/templates';
import type { Project } from '../core/types';
import type { CloudView } from '../store/cloudstate';
import { reducer } from '../store/reducer';
import type { State } from '../store/reducer';
import { newest } from '../store/shelf';
import type { Shelf } from '../store/shelf';
import { fakeFirestore, fetchFrom } from './firestore';
import type { FakeFirestore } from './firestore';

export const FAULTS = ['offline', 'lost', '401', '403', '429', '500', 'close', 'closeAfter'] as const;
export type Fault = (typeof FAULTS)[number];

export interface Net {
  db: FakeFirestore;
  n: number;
  fault: ((n: number) => Fault | null) | null;
  log: string[];
}

const START = Date.parse('2026-12-24T09:00:00Z');
const real = Date.now.bind(Date);

export const openNet = (): Net => {
  const net: Net = { db: fakeFirestore(), n: 0, fault: null, log: [] };
  const through = fetchFrom(net.db);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: { body?: string; headers?: Record<string, string> }) => {
    const at = net.n++;
    const path = decodeURIComponent(decodeURIComponent(url.replace(/^.*documents/, ''))).replace(/\?.*/, '');
    net.log.push((init?.body ? 'POST ' : 'GET ') + path);
    const f = net.fault?.(at) ?? null;
    await Promise.resolve();
    if (f === 'offline') throw new TypeError('net');
    if (f === 'close') return new Promise<Response>(() => undefined);
    if (f && /^\d+$/.test(f)) return new Response('{}', { status: Number(f) });
    const answer = await through(url, init);
    if (f === 'lost') throw new TypeError('net');
    if (f === 'closeAfter') return new Promise<Response>(() => undefined);
    return answer;
  }));
  return net;
};

export const make = (id: string, name = id, updated = START - 86_400_000): Project => ({ ...newProject(blank(), name), id, updated, sample: false });

let tick = 0;
let sample = 0;

export class Device {
  state: State;
  cloud: CloudState | null = null;
  own = { uid: '', ids: [] as string[] };
  shelf = new Map<string, Shelf>();
  view: Partial<CloudView> = {};
  clash: string[] = [];
  e!: Engine;
  gone = false;
  full = false;
  constructor(list: Project[], public who: string | null = 'u1', public skew = 0) {
    this.state = { list, cur: list[0].id, sel: null };
    this.boot();
  }

  boot(): void {
    this.e = createEngine({
      port: { ask: async m => {
        try {
          if (m.do === 'who') return { ok: true, value: this.who === null ? null : { id: this.who, email: this.who + '@mail.by', name: '', phone: '' } };
          if (m.do !== 'pull' && m.do !== 'push') return { ok: false, code: 'failed' };
          if (m.uid !== this.who) return { ok: false, code: 'signed-out' };
          const who = { uid: m.uid, token: m.uid, renew: () => (this.gone ? Promise.reject(new CloudError('signed-out')) : Promise.resolve(m.uid)) };
          return { ok: true, value: m.do === 'pull' ? await pull(who, m.since) : await push(who, m.item) };
        } catch (e) {
          return { ok: false, code: e instanceof CloudError ? e.code : 'failed' };
        }
      }, close: () => undefined },
      read: () => this.cloud,
      save: s => {
        if (this.full) return false;
        this.cloud = structuredClone(s);
        return true;
      },
      apply: (n, from, next) => { queueMicrotask(() => this.act({ t: 'sync', n, from, list: next })); },
      empty: () => ({ ...newProject(blank(), 'Новый проект'), id: 'new' + ++sample }),
      sample: () => ({ ...make('sample' + ++sample, 'Пример'), sample: true }),
      me: () => undefined,
      own: { read: uid => (this.own.uid === uid ? this.own.ids : []), save: (uid, ids) => { this.own = { uid, ids }; } },
      shelf: {
        get: async uid => this.shelf.get(uid) ?? null,
        put: async (uid, s) => { this.shelf.set(uid, structuredClone({ state: s.state ?? this.shelf.get(uid)?.state ?? null, list: newest(s.list, this.shelf.get(uid)?.list ?? []) })); },
        drop: async uid => { this.shelf.delete(uid); }
      },
      view: v => { this.view = { ...this.view, ...v }; },
      clash: names => { this.clash.push(...names); },
      now: () => 7
    });
    this.e.list(this.state.list, undefined);
  }

  act(a: Parameters<typeof reducer>[1]): void {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(START + ++tick * 1000 + this.skew);
    const next = reducer(this.state, a);
    clock.mockRestore();
    if (next === this.state) return;
    this.state = next;
    this.e.list(next.list, next.sync);
  }

  async sync(): Promise<string> {
    let stuck = true;
    const run = this.e.run().then(c => {
      stuck = false;
      return c;
    });
    const waited = new Promise<string>(done => { setTimeout(() => done('stuck'), 0); });
    let code = await Promise.race([run, waited]);
    for (let i = 0; i < 40 && stuck; i++) code = await Promise.race([run, new Promise<string>(done => { setTimeout(() => done('stuck'), 0); })]);
    if (stuck) this.restart();
    return code;
  }

  restart(): void {
    this.e.stop();
    this.boot();
  }

  rename(id: string, value: string): void {
    this.act({ t: 'meta', id, field: 'address', value });
  }

  text(): string {
    return this.state.list.filter(p => !p.sample).map(p => p.id + ':' + p.name + ':' + (p.address ?? '')).sort().join('\n');
  }

  names(): string[] {
    return this.state.list.filter(p => !p.sample).map(p => p.name).sort();
  }
}

export const inCloud = (net: Net, uid: string): { id: string; updated: number; gone: boolean; data: string }[] => [...net.db.docs].filter(([k]) => k.includes('/users/' + uid + '/projects/')).map(([k, d]) => ({ id: k.split('/').pop() ?? '', updated: Number(d.fields.updated.integerValue), gone: d.fields.gone.booleanValue === true, data: d.fields.data.stringValue ?? '' }));

export const blankSample = (): Project => ({ ...make('s' + ++sample, 'Пример'), sample: true });
export { codeOf, faultOf, freshCloud, real };
