import type { CloudState } from '../core/cloudtypes';
import { normCloud } from '../core/cloudtypes';
import { normProject } from '../core/project';
import type { Project } from '../core/types';
import { normLib } from './lib';
import type { Lib } from './lib';
import { normLibCloud } from './libcloud';
import type { LibCloud } from './libcloud';

export interface Shelf {
  state: CloudState | null;
  list: Project[];
}

const DB_NAME = 'ampli-shelf';
const STORE = 's';

const open = (): Promise<IDBDatabase> => new Promise((resolve, reject) => {
  const r = indexedDB.open(DB_NAME, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const r = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(r.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const norm = (o: unknown): Shelf | null => {
  if (!o || typeof o !== 'object') return null;
  const { state, list } = o as Partial<Record<keyof Shelf, unknown>>;
  return { state: normCloud(state), list: (Array.isArray(list) ? list : []).map(p => normProject(p, true)).filter(p => p !== null) };
};

export const newest = (a: readonly Project[], b: readonly Project[]): Project[] => {
  const all = new Map(a.map(p => [p.id, p]));
  for (const p of b) if (!((all.get(p.id)?.updated ?? -Infinity) >= p.updated)) all.set(p.id, p);
  return [...all.values()];
};

export const getShelf = async (uid: string): Promise<Shelf | null> => norm(await run('readonly', s => s.get(uid) as IDBRequest<unknown>));

export async function putShelf(uid: string, add: Shelf): Promise<void> {
  const was = await getShelf(uid);
  await run('readwrite', s => s.put({ state: add.state ?? was?.state ?? null, list: newest(add.list, was?.list ?? []) }, uid));
}

export const dropShelf = async (uid: string): Promise<void> => {
  await run('readwrite', s => s.delete(uid));
};

const libKey = (uid: string): string => 'lib:' + uid;

export async function getLibShelf(uid: string): Promise<{ lib: Lib; state: LibCloud } | null> {
  const o = await run('readonly', s => s.get(libKey(uid)) as IDBRequest<{ lib?: unknown; state?: unknown } | undefined>);
  const state = normLibCloud(o?.state);
  return state && { lib: normLib(o?.lib), state };
}

export async function putLibShelf(uid: string, v: { lib: Lib; state: LibCloud }): Promise<void> {
  await run('readwrite', s => s.put({ lib: { ...v.lib, usage: {} }, state: v.state }, libKey(uid)));
}

export const shelved = async (): Promise<Project[]> => (await run('readonly', s => s.getAll() as IDBRequest<unknown[]>)).flatMap(o => norm(o)?.list ?? []);
