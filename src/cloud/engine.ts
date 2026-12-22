import type { Project } from '../core/types';
import type { CloudState } from '../core/cloudtypes';
import { applyCloud, dropLost, noteDeleted, planPull, planPush } from '../core/cloudsync';
import type { CloudView } from '../store/cloudstate';
import type { CloudCode, Pulled } from './rest';
import type { Port } from './port';

export interface EngineIo {
  port: Port;
  read: () => CloudState | null;
  save: (s: CloudState) => void;
  apply: (n: number, from: Project[], list: Project[]) => void;
  empty: () => Project;
  view: (v: Partial<CloudView>) => void;
  clash: (names: string[]) => void;
  now: () => number;
}

export interface Engine {
  list: (list: Project[], n: number | undefined) => void;
  run: () => Promise<void>;
  stop: () => void;
}

const OVERLAP_MS = 60_000;
const ROUNDS = 4;

class Halt extends Error {
  code: CloudCode;
  constructor(code: CloudCode) {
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
  let running: Promise<void> | null = null;
  let again = false;
  let stopped = false;

  const state = (): CloudState => {
    const s = stopped ? null : io.read();
    if (!s) throw new Halt('signed-out');
    return s;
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

  const round = async (full: boolean): Promise<'done' | 'again' | 'full'> => {
    const start = state();
    const got = await ask<Pulled>({ do: 'pull', uid: start.uid, since: full ? '' : sinceBefore(start.since) });
    const from = state();
    const plan = planPull(latest, got.docs, from);
    const held = new Set(plan.held);
    if (!held.size) plan.state.since = got.at;
    io.view({ held: held.size });
    if (plan.put.length || plan.del.length) {
      const only = latest.every(p => p.sample);
      let list = applyCloud(latest, plan.put, plan.del);
      if (only && plan.put.length) {
        const top = freshest(plan.put);
        list = [top, ...list.filter(p => p !== top)].filter(p => !p.sample);
      }
      if (!list.length) list = [io.empty()];
      if (!(await settle(list))) return 'again';
      if (plan.clash.length) io.clash(plan.clash);
    }
    io.save(noteDeleted(plan.state, state().del.filter(id => !from.del.includes(id)), []));
    if (full) io.save(dropLost(state(), latest, held));
    const out = planPush(latest, state(), held);
    io.view({ big: out.big });
    if (out.lost && !full) return 'full';
    let stale = false;
    let refused = false;
    for (const item of out.items) {
      const before = state();
      io.save({ ...before, sent: { ...before.sent, [item.id]: item.updated } });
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
      io.save({ ...s, sent, base: item.gone ? base : { ...base, [item.id]: item.updated }, del: s.del.filter(id => id !== item.id || !item.gone) });
    }
    if (refused && !stale) throw new Halt('failed');
    return stale ? 'full' : 'done';
  };

  const work = async (): Promise<void> => {
    io.view({ phase: 'busy' });
    try {
      let mode: 'done' | 'again' | 'full' = 'again';
      for (let i = 0; i < ROUNDS && mode !== 'done'; i++) mode = await round(mode === 'full');
      if (stopped) return;
      io.view(mode === 'done' ? { phase: 'ok', at: io.now() } : { phase: 'wait' });
    } catch (e) {
      if (stopped) return;
      const code = e instanceof Halt ? e.code : 'failed';
      io.view({ phase: code === 'offline' || code === 'signed-out' || code === 'unverified' ? code : 'error' });
    }
  };

  return {
    list: (list, n) => {
      const before = latest;
      latest = list;
      const ours = n !== undefined && n !== applied;
      if (ours) applied = n;
      else if (before.length) {
        const s = io.read();
        if (s) {
          const marked = noteDeleted(s, before.map(p => p.id), list.map(p => p.id));
          if (marked !== s) io.save(marked);
        }
      }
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
        do {
          again = false;
          await work();
        } while (again && !stopped);
        running = null;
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
