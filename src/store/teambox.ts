import { useSyncExternalStore } from 'react';
import type { TeamMark, TeamRole } from '../core/team';
import type { RawMark } from '../core/teamwork';
import type { LeadDoc } from '../core/teamtypes';

export const TEAM_KEY = 'ampli-team';
export const TEAM_DB = 'ampli-team';

export interface CrewObject {
  lead: string;
  id: string;
  updated: number;
  marked: string;
  data: string;
  newer: boolean;
  marks: Record<string, TeamMark>;
  mine: Record<string, RawMark>;
}

export interface CrewTeam {
  lead: string;
  name: string;
  role: TeamRole;
  me: string;
}

export interface TeamMeta {
  uid: string;
  lead: LeadDoc | null;
  crews: CrewTeam[];
  pub: Record<string, string>;
  close: string[];
  at: number;
}

export interface TeamBox extends TeamMeta {
  objects: CrewObject[];
}

const STORE = 't';
const metaKey = (uid: string): string => 'm:' + uid;
const objectKey = (uid: string, lead: string, id: string): string => 'o:' + uid + ':' + lead + ':' + id;
const objectsOf = (uid: string): IDBKeyRange => IDBKeyRange.bound('o:' + uid + ':', 'o:' + uid + ':\uffff');

export const freshTeam = (uid: string): TeamMeta => ({ uid, lead: null, crews: [], pub: {}, close: [], at: 0 });

const open = (): Promise<IDBDatabase> => new Promise((resolve, reject) => {
  const r = indexedDB.open(TEAM_DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});

async function within<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore, done: (v: T) => void) => void): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      let out: T | undefined;
      work(tx.objectStore(STORE), v => { out = v; });
      tx.oncomplete = () => resolve(out as T);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

let box: TeamBox | null = null;
let turn = 0;
const subs = new Set<() => void>();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(TEAM_KEY);

const show = (next: TeamBox | null): void => {
  box = next;
  subs.forEach(f => f());
};

const flag = (b: TeamMeta): void => {
  try {
    if (b.lead || b.crews.length) localStorage.setItem(TEAM_KEY, b.uid);
    else localStorage.removeItem(TEAM_KEY);
  } catch (e) {
    void e;
  }
};

export const hasTeam = (): boolean => {
  try {
    return !!localStorage.getItem(TEAM_KEY);
  } catch (e) {
    void e;
    return false;
  }
};

export const unsentAt = (b: TeamBox | null): number => (b?.objects ?? []).reduce((m, o) => Object.values(o.mine).reduce((k, x) => Math.max(k, x.at), m), 0);

export const teamBox = (): TeamBox | null => box;

export async function openTeam(uid: string): Promise<TeamBox> {
  const mine = ++turn;
  const got = await within<TeamBox>('readonly', (s, done) => {
    const meta = s.get(metaKey(uid)) as IDBRequest<TeamMeta | undefined>;
    const all = s.getAll(objectsOf(uid)) as IDBRequest<CrewObject[]>;
    all.onsuccess = () => done({ ...freshTeam(uid), ...meta.result, objects: all.result });
  });
  if (mine === turn) show(got);
  return got;
}

const reload = async (uid: string): Promise<void> => {
  await openTeam(uid);
  channel?.postMessage(uid);
};

export async function editTeam(uid: string, fn: (m: TeamMeta) => TeamMeta): Promise<void> {
  const next = await within<TeamMeta>('readwrite', (s, done) => {
    const r = s.get(metaKey(uid)) as IDBRequest<TeamMeta | undefined>;
    r.onsuccess = () => {
      const m = fn({ ...freshTeam(uid), ...r.result });
      s.put(m, metaKey(uid));
      done(m);
    };
  });
  flag(next);
  await reload(uid);
}

export async function editObject(uid: string, lead: string, id: string, fn: (o: CrewObject | null) => CrewObject | null): Promise<void> {
  await within<null>('readwrite', s => {
    const key = objectKey(uid, lead, id);
    const r = s.get(key) as IDBRequest<CrewObject | undefined>;
    r.onsuccess = () => {
      const next = fn(r.result ?? null);
      if (next) s.put(next, key);
      else s.delete(key);
    };
  });
  await reload(uid);
}

export async function dropTeams(): Promise<void> {
  await within<null>('readwrite', s => { s.clear(); });
  try {
    localStorage.removeItem(TEAM_KEY);
  } catch (e) {
    void e;
  }
  show(null);
}

channel?.addEventListener('message', (e: MessageEvent<string>) => {
  if (box?.uid === e.data) void openTeam(e.data).catch(() => undefined);
});

export const closeTeamBox = (): void => {
  turn += 1;
  show(null);
};

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export const useTeamBox = (): TeamBox | null => useSyncExternalStore(subscribe, teamBox, teamBox);
