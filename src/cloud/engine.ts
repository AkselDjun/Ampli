import type { Project } from '../core/types';
import { liveMark } from '../core/live';
import type { CloudState } from '../core/cloudtypes';
import { freshCloud } from '../core/cloudtypes';
import { applyCloud, dropLost, noteDeleted, planPull, planPush } from '../core/cloudsync';
import type { JoinVersions } from '../core/cloudsync';
import type { CloudView } from '../store/cloudstate';
import { newest } from '../store/shelf';
import type { Shelf } from '../store/shelf';
import type { Person } from '../account/person';
import type { CloudCode, Pulled } from './rest';
import type { Port } from './port';

export interface EngineIo {
  port: Port;
  read: () => CloudState | null;
  save: (s: CloudState) => boolean | void;
  apply: (n: number, from: Project[], list: Project[]) => void;
  empty: () => Project;
  sample: () => Project;
  me: (p: Person) => void;
  own: { read: (uid: string) => string[]; save: (uid: string, ids: string[]) => void };
  shelf: { get: (uid: string) => Promise<Shelf | null>; put: (uid: string, s: Shelf) => Promise<void>; drop: (uid: string) => Promise<void> };
  view: (v: Partial<CloudView>) => void;
  clash: (names: string[]) => void;
  now: () => number;
  arranged?: (uid: string) => Promise<void>;
  after?: (uid: string) => Promise<void>;
  join?: JoinVersions;
}

export type EngineCode = CloudCode | 'full';

export interface Engine {
  list: (list: Project[], n: number | undefined) => void;
  run: () => Promise<EngineCode | ''>;
  stop: () => void;
}

const OVERLAP_MS = 60_000;
const ROUNDS = 4;

class Halt extends Error {
  code: EngineCode;
  constructor(code: EngineCode) {
    super(code);
    this.code = code;
  }
}

export const sinceBefore = (at: string): string => (at ? new Date(Date.parse(at) - OVERLAP_MS).toISOString() : '');

const freshest = (put: Project[]): Project => put.reduce((a, b) => (b.updated > a.updated ? b : a));

export function createEngine(io: EngineIo): Engine {
  let latest: Project[] = [];
  let applied = 0;
  let next = 0;
  let waiting: { n: number; done: (ok: boolean) => void } | null = null;
  let running: Promise<EngineCode | ''> | null = null;
  let again = false;
  let stopped = false;
  let settled = '';

  const state = (): CloudState => {
    const s = stopped ? null : io.read();
    if (!s) throw new Halt('signed-out');
    return s;
  };

  const keep = (s: CloudState): void => {
    if (io.save(s) === false) throw new Halt('full');
  };

  const tryKeep = (s: CloudState): void => {
    const was = state();
    keep(s);
    keep(was);
  };

  const ask = async <T>(m: Parameters<Port['ask']>[0]): Promise<T> => {
    const r = await io.port.ask(m);
    if (!r.ok) throw new Halt(r.code);
    return r.value as T;
  };

  const settle = (list: Project[]): Promise<boolean> => {
    const n = ++next;
    return new Promise(done => {
      waiting = { n, done };
      io.apply(n, latest, list);
    });
  };

  const owned = (): void => {
    if (settled) io.own.save(settled, latest.filter(p => !p.sample).map(p => p.id));
  };

  const arrange = async (uid: string): Promise<void> => {
    if (settled === uid && io.read()?.uid === uid) return;
    settled = '';
    const mine = await io.shelf.get(uid);
    const was = io.read();
    if (was?.uid !== uid) {
      const next = mine?.state ?? freshCloud(uid);
      if (was) {
        const ids = [...new Set([...io.own.read(was.uid), ...Object.keys(was.base), ...Object.keys(was.sent)])];
        await io.shelf.put(was.uid, { state: was, list: latest.filter(p => !p.sample && ids.includes(p.id)) });
        keep({ ...next, away: [...was.away, { uid: was.uid, ids }].filter(a => a.uid !== uid) });
      } else keep(next);
    }
    for (let i = 0; i < ROUNDS; i++) {
      const { away } = state();
      const from = latest;
      const out: Project[] = [];
      for (const a of away) {
        const theirs = from.filter(p => !p.sample && a.ids.includes(p.id));
        if (theirs.length) await io.shelf.put(a.uid, { state: null, list: theirs });
        out.push(...theirs);
      }
      if (from !== latest) continue;
      const stay = from.filter(p => !out.includes(p));
      const back = mine?.list ?? [];
      const list = newest(back.length && stay.every(p => p.sample) ? stay.filter(p => p.demo) : stay, back);
      if ((out.length || back.length) && !(await settle(list.length ? list : [io.sample()]))) continue;
      keep({ ...state(), away: [] });
      if (mine) await io.shelf.drop(uid);
      settled = uid;
      owned();
      return;
    }
    throw new Halt('busy');
  };

  const round = async (full: boolean): Promise<'done' | 'again' | 'full'> => {
    const start = state();
    const got = await ask<Pulled>({ do: 'pull', uid: start.uid, since: full ? '' : sinceBefore(start.since) });
    const from = state();
    const plan = planPull(latest, got.docs, from, io.join);
    const held = new Set(plan.held);
    if (!held.size) plan.state.since = got.at;
    io.view({ held: held.size });
    if (plan.put.length || plan.del.length) {
      const only = latest.every(p => p.sample);
      let list = applyCloud(latest, plan.put, plan.del);
      if (only && plan.put.length) {
        const top = freshest(plan.put);
        list = [top, ...list.filter(p => p !== top)].filter(p => !p.sample || p.demo);
      }
      if (!list.length) list = [io.empty()];
      tryKeep(plan.state);
      if (!(await settle(list))) return 'again';
      if (plan.clash.length) io.clash(plan.clash);
    }
    keep(noteDeleted(plan.state, state().del.filter(id => !from.del.includes(id)), []));
    if (full) keep(dropLost(state(), latest, held));
    const out = planPush(latest, state(), held);
    io.view({ big: out.big });
    if (out.lost && !full) return 'full';
    let stale = false;
    let refused = false;
    for (const item of out.items) {
      const before = state();
      keep({ ...before, sent: { ...before.sent, [item.id]: item.updated }, sum: { ...before.sum, [item.id]: liveMark(item.data) } });
      const r = await io.port.ask({ do: 'push', uid: before.uid, item });
      if (!r.ok && r.code !== 'failed') throw new Halt(r.code);
      if (!r.ok || r.value === 'stale') {
        if (r.ok) stale = true;
        else refused = true;
        continue;
      }
      const s = state();
      const { [item.id]: _s, ...sent } = s.sent;
      void _s;
      const { [item.id]: _b, ...base } = s.base;
      void _b;
      const { [item.id]: _m, ...sum } = s.sum ?? {};
      void _m;
      keep({ ...s, sent, sum, base: item.gone ? base : { ...base, [item.id]: item.updated }, del: s.del.filter(id => id !== item.id || !item.gone) });
    }
    if (refused && !stale) throw new Halt('failed');
    return stale ? 'full' : 'done';
  };

  const work = async (): Promise<EngineCode | ''> => {
    io.view({ phase: 'busy' });
    try {
      const me = await ask<Person | null>({ do: 'who' });
      if (!me) throw new Halt('signed-out');
      io.me(me);
      await arrange(me.id);
      await io.arranged?.(me.id);
      let mode: 'done' | 'again' | 'full' = 'again';
      for (let i = 0; i < ROUNDS && mode !== 'done'; i++) mode = await round(mode === 'full');
      if (!stopped) await io.after?.(me.id);
      if (stopped) return '';
      io.view(mode === 'done' ? { phase: 'ok', at: io.now() } : { phase: 'wait' });
      return mode === 'done' ? '' : 'busy';
    } catch (e) {
      if (stopped) return '';
      const code = e instanceof Halt ? e.code : 'failed';
      io.view({ phase: code === 'offline' || code === 'signed-out' || code === 'unverified' || code === 'full' ? code : 'error' });
      return code;
    }
  };

  return {
    list: (list, n) => {
      const before = latest;
      latest = list;
      const ours = n !== undefined && n !== applied;
      if (ours) {
        applied = n;
        next = Math.max(next, n);
      } else if (before.length) {
        const s = io.read();
        if (s) {
          const marked = noteDeleted(s, before.map(p => p.id), list.map(p => p.id));
          if (marked !== s) io.save(marked);
        }
      }
      owned();
      if (!waiting) return;
      const w = waiting;
      if (n === w.n || list !== before) {
        waiting = null;
        w.done(n === w.n);
      }
    },
    run: () => {
      if (running) {
        again = true;
        return running;
      }
      running = (async () => {
        let code: EngineCode | '';
        do {
          again = false;
          code = await work();
        } while (again && !code && !stopped);
        running = null;
        return code;
      })();
      return running;
    },
    stop: () => {
      stopped = true;
      waiting?.done(false);
      waiting = null;
    }
  };
}
