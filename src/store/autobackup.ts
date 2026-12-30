import type { Project } from '../core/types';
import { referencedPhotoIds } from '../core/photos';
import { autoDay, autoDue, autoFileName, autoPrune, isAutoFile } from '../core/autobackup';
import { backupArchive, markBackup } from './backup';
import { AUTO_OF, readCloud } from './cloudstate';
import { loadLib } from './lib';
import { libData } from './libfile';
import { storeClosed } from './storage';

export const AUTO_AT = 'ampli-autobackup-at';
const DB_NAME = 'ampli-autobackup';
const COPIES = 'copies';
const META = 'meta';
const FOLDER = 'folder';
const OLD_SAMPLES = 'old-samples';

export type FolderPerm = 'granted' | 'prompt' | 'denied';
export type FolderResult = 'none' | 'written' | 'prompt' | 'failed';

export interface AutoCopy {
  day: string;
  at: number;
  projects: number;
  photos: number;
  size: number;
}

interface Stored extends AutoCopy {
  text: string;
}

const lastOwner = (): string => {
  try {
    return localStorage.getItem(AUTO_OF) ?? '';
  } catch (e) {
    void e;
    return '';
  }
};

const owner = (): string => readCloud()?.uid ?? lastOwner();
const keyOf = (day: string, uid: string): string => (uid ? day + '|' + uid : day);
const dayOf = (key: string): string => key.slice(0, 10);
const isOf = (key: string, uid: string): boolean => key === keyOf(dayOf(key), uid);

interface Writable {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
}

interface DirHandle {
  name: string;
  queryPermission?: (o: { mode: 'readwrite' }) => Promise<FolderPerm>;
  requestPermission?: (o: { mode: 'readwrite' }) => Promise<FolderPerm>;
  getFileHandle: (name: string, o: { create: boolean }) => Promise<{ createWritable: () => Promise<Writable> }>;
  removeEntry: (name: string) => Promise<void>;
  keys: () => AsyncIterable<string>;
}

type Picker = (o: { id: string; mode: 'readwrite'; startIn: string }) => Promise<DirHandle>;

const picker = (): Picker | undefined => {
  const f = (globalThis as { showDirectoryPicker?: unknown }).showDirectoryPicker;
  return typeof f === 'function' ? (f as Picker) : undefined;
};

let dbp: Promise<IDBDatabase> | null = null;
let held: DirHandle | null | undefined;

export function resetAutoDb(): void {
  dbp = null;
  held = undefined;
}

function db(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined' || !indexedDB) {
        reject(new Error('no indexedDB'));
        return;
      }
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore(COPIES, { keyPath: 'day' });
        r.result.createObjectStore(META);
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    dbp.catch(() => {
      dbp = null;
    });
  }
  return dbp;
}

async function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise<T>((resolve, reject) => {
    const r = fn(d.transaction(store, mode).objectStore(store));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

const readNum = (k: string): number => {
  try {
    return Number(localStorage.getItem(k)) || 0;
  } catch (e) {
    void e;
    return 0;
  }
};

export const lastAuto = (): number => readNum(AUTO_AT);

const markAuto = (now: number): void => {
  try {
    localStorage.setItem(AUTO_AT, String(now));
  } catch (e) {
    void e;
  }
};

export const folderSupported = (): boolean => !!picker();

async function folderHandle(): Promise<DirHandle | null> {
  if (held !== undefined) return held;
  try {
    const h = (await run<unknown>(META, 'readonly', s => s.get(FOLDER))) as DirHandle | undefined;
    held = h && typeof h.getFileHandle === 'function' ? h : null;
  } catch (e) {
    void e;
    held = null;
  }
  return held;
}

const permOf = async (h: DirHandle): Promise<FolderPerm> => {
  try {
    return h.queryPermission ? await h.queryPermission({ mode: 'readwrite' }) : 'granted';
  } catch (e) {
    void e;
    return 'denied';
  }
};

export async function folderInfo(): Promise<{ name: string; perm: FolderPerm } | null> {
  const h = await folderHandle();
  return h ? { name: h.name, perm: await permOf(h) } : null;
}

export async function chooseFolder(): Promise<{ name: string } | null> {
  const pick = picker();
  if (!pick) return null;
  let h: DirHandle;
  try {
    h = await pick({ id: 'ampli-autobackup', mode: 'readwrite', startIn: 'documents' });
  } catch (e) {
    void e;
    return null;
  }
  held = h;
  try {
    await run(META, 'readwrite', s => s.put(h, FOLDER));
  } catch (e) {
    void e;
  }
  return { name: h.name };
}

export async function allowFolder(): Promise<boolean> {
  const h = await folderHandle();
  if (!h) return false;
  try {
    const p = h.requestPermission ? await h.requestPermission({ mode: 'readwrite' }) : 'granted';
    return p === 'granted';
  } catch (e) {
    void e;
    return false;
  }
}

export async function forgetFolder(): Promise<void> {
  held = null;
  try {
    await run(META, 'readwrite', s => s.delete(FOLDER));
  } catch (e) {
    void e;
  }
}

async function toFolder(day: string, text: string): Promise<FolderResult> {
  const h = await folderHandle();
  if (!h) return 'none';
  if ((await permOf(h)) !== 'granted') return 'prompt';
  try {
    const w = await (await h.getFileHandle(autoFileName(day), { create: true })).createWritable();
    await w.write(text);
    await w.close();
    const days: string[] = [];
    for await (const name of h.keys()) if (isAutoFile(name)) days.push(name.slice(-15, -5));
    for (const d of autoPrune(days)) await h.removeEntry(autoFileName(d));
    return 'written';
  } catch (e) {
    void e;
    return 'failed';
  }
}

export async function autoCopies(): Promise<AutoCopy[]> {
  try {
    const all = await run<Stored[]>(COPIES, 'readonly', s => s.getAll());
    const uid = owner();
    return all.filter(c => isOf(c.day, uid)).map(({ day, at, projects, photos, size }) => ({ day: dayOf(day), at, projects, photos, size })).sort((a, b) => b.at - a.at);
  } catch (e) {
    void e;
    return [];
  }
}

export async function autoCopyText(day: string): Promise<string | null> {
  try {
    const r = await run<Stored | undefined>(COPIES, 'readonly', s => s.get(keyOf(day, owner())));
    return r ? r.text : null;
  } catch (e) {
    void e;
    return null;
  }
}

export async function claimCopies(uid: string): Promise<void> {
  try {
    const free = lastOwner();
    const have = (await run<IDBValidKey[]>(COPIES, 'readonly', s => s.getAllKeys())).map(String);
    for (const key of have) {
      const day = keyOf(dayOf(key), uid);
      if (day === key || (!isOf(key, '') && !isOf(key, free))) continue;
      const c = await run<Stored | undefined>(COPIES, 'readonly', s => s.get(key));
      if (c && !have.includes(day)) await run(COPIES, 'readwrite', s => s.put({ ...c, day }));
      await run(COPIES, 'readwrite', s => s.delete(key));
    }
    localStorage.removeItem(AUTO_OF);
  } catch (e) {
    void e;
  }
}

export async function keepOldSamples(list: Project[], now = Date.now()): Promise<boolean> {
  try {
    const own = list.map(p => ({ ...p, sample: false }));
    const { text } = await backupArchive(own, now);
    if (storeClosed()) return false;
    const rec: Stored = { day: autoDay(now), at: now, projects: own.length, photos: referencedPhotoIds(own).size, size: new Blob([text]).size, text };
    await run(META, 'readwrite', s => s.put(rec, OLD_SAMPLES));
    return (await oldSamples())?.at === now;
  } catch (e) {
    void e;
    return false;
  }
}

export async function oldSamples(): Promise<(AutoCopy & { text: string }) | null> {
  try {
    return (await run<Stored | undefined>(META, 'readonly', s => s.get(OLD_SAMPLES))) ?? null;
  } catch (e) {
    void e;
    return null;
  }
}

export async function dropAutoCopies(): Promise<void> {
  held = null;
  await run(COPIES, 'readwrite', s => s.clear());
  await run(META, 'readwrite', s => s.clear());
  localStorage.removeItem(AUTO_AT);
  localStorage.removeItem(AUTO_OF);
}

export async function autoBackup(list: Project[], now = Date.now(), force = false): Promise<{ day: string; folder: FolderResult } | null> {
  if (force ? !list.some(p => !p.sample) : !autoDue(list, lastAuto(), now)) return null;
  const own = list.filter(p => !p.sample);
  const uid = owner();
  try {
    const { text } = await backupArchive(list, now, libData(loadLib()));
    if (storeClosed()) return null;
    const day = autoDay(now);
    const rec: Stored = { day: keyOf(day, uid), at: now, projects: own.length, photos: referencedPhotoIds(own).size, size: new Blob([text]).size, text };
    await run(COPIES, 'readwrite', s => s.put(rec));
    const keys = (await run<IDBValidKey[]>(COPIES, 'readonly', s => s.getAllKeys())).map(String);
    for (const d of autoPrune(keys.filter(k => isOf(k, uid)))) await run(COPIES, 'readwrite', s => s.delete(d));
    markAuto(now);
    const folder = await toFolder(day, text);
    if (folder === 'written') markBackup(now);
    return { day, folder };
  } catch (e) {
    void e;
    return null;
  }
}
