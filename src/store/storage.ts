import type { Project } from '../core/types';
import { newProject, normProject } from '../core/project';
import { blank } from '../core/templates';
import { bootDemos, demosSeen } from './demos';
import { SCHEMA, needsMigration } from '../core/migrate';
import { dropCopies, newestCopy, putLocal } from './local';

export { SCHEMA };

export const KEY = 'ampli-v1';
export const OLDKEY = 'raschet-shchitka-v3';
export const BOOT_KEY = 'ampli-boot';
export const DB_NAME = 'ampli-projects';
const DB_VERSION = 1;
const OPEN_MS = 10_000;
export const PREMIGRATE_KEY = 'ampli-premigrate-' + SCHEMA;
const STORE = 'p';

export interface Store {
  cur: string;
  list: Project[];
}

export type BootSource = 'legacy' | 'boot' | 'empty';

export interface Boot extends Store {
  source: BootSource;
  order: string[];
}

export interface BootRecord {
  schema: number;
  cur: string;
  order: string[];
  project: unknown;
}

const idIn = (p: unknown): unknown => (p && typeof p === 'object' && 'id' in p ? p.id : undefined);

export function keepPremigration(raw: unknown[]): void {
  const old = raw.filter(needsMigration);
  try {
    dropCopies(newestCopy());
    if (!old.length) return;
    const was = JSON.parse(localStorage.getItem(PREMIGRATE_KEY) ?? 'null') as { at: number; list: unknown[] } | null;
    const kept = was && Array.isArray(was.list) ? was.list : [];
    const ids = new Set(kept.map(idIn));
    const list = [...kept, ...old.filter(p => !ids.has(idIn(p)))];
    if (list.length > kept.length && putLocal(PREMIGRATE_KEY, JSON.stringify({ at: was?.at ?? Date.now(), schema: SCHEMA, list }))) dropCopies(PREMIGRATE_KEY);
  } catch (e) {
    void e;
  }
}

const fromLegacy = (): Store | null => {
  const r = localStorage.getItem(KEY);
  if (r) {
    const o = JSON.parse(r);
    if (o && Array.isArray(o.list)) {
      keepPremigration(o.list as unknown[]);
      const gone = new Set(deletedIds());
      const list = (o.list as unknown[]).map(x => normProject(x, true)).filter((x): x is Project => !!x && !gone.has(x.id));
      if (list.length) return { list, cur: list.some(x => x.id === o.cur) ? o.cur : list[0].id };
    }
  }
  return null;
};

const fromOld = (): Store | null => {
  const old = localStorage.getItem(OLDKEY);
  if (old) {
    const pr = normProject({ ...JSON.parse(old), name: 'Моя квартира' });
    if (pr) return { list: [pr], cur: pr.id };
  }
  return null;
};

const fromBoot = (): Boot | null => {
  const r = localStorage.getItem(BOOT_KEY);
  if (!r) return null;
  const o = JSON.parse(r) as Partial<BootRecord> | null;
  if (o) keepPremigration([o.project]);
  const pr = o ? normProject(o.project, true) : null;
  if (!o || !pr) return null;
  const order = Array.isArray(o.order) ? o.order.filter((x): x is string => typeof x === 'string') : [];
  return { list: [pr], cur: pr.id, order: order.includes(pr.id) ? order : [...order, pr.id], source: 'boot' };
};

export const emptySample = (): Project => newProject({ ...blank(), sample: true }, 'Новый проект');

export function loadBoot(): Boot {
  try {
    const legacy = fromLegacy();
    if (legacy) return { ...legacy, order: legacy.list.map(x => x.id), source: 'legacy' };
  } catch (e) {
    void e;
  }
  try {
    const boot = fromBoot();
    if (boot) return boot;
  } catch (e) {
    void e;
  }
  try {
    const old = fromOld();
    if (old) return { ...old, order: old.list.map(x => x.id), source: 'legacy' };
  } catch (e) {
    void e;
  }
  const made = bootDemos();
  const list = made.length ? made : [emptySample()];
  return { list, cur: list[0].id, order: list.map(x => x.id), source: 'empty' };
}

export const isFirstRun = (): boolean => {
  try {
    const has = (k: string): boolean => localStorage.getItem(k) !== null;
    return ![KEY, OLDKEY, BOOT_KEY].some(has) && !(has(REVISION_KEY) && demosSeen());
  } catch (e) {
    void e;
    return true;
  }
};

export function loadStore(): Store {
  const { list, cur } = loadBoot();
  return { list, cur };
}

export function saveStore(s: Store): boolean {
  return putLocal(KEY, JSON.stringify(s));
}

export function saveBoot(cur: Project, order: string[]): boolean {
  const rec: BootRecord = { schema: SCHEMA, cur: cur.id, order, project: cur };
  return putLocal(BOOT_KEY, JSON.stringify(rec));
}

let dbp: Promise<IDBDatabase> | null = null;
let conn: IDBDatabase | null = null;

function db(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('no indexedDB'));
        return;
      }
      let late = false;
      const timer = setTimeout(() => {
        late = true;
        reject(new Error('indexedDB timeout'));
      }, OPEN_MS);
      const r = indexedDB.open(DB_NAME, DB_VERSION);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => {
        const d = r.result;
        clearTimeout(timer);
        if (late) {
          d.close();
          return;
        }
        conn = d;
        d.onclose = () => forget(d);
        d.onversionchange = () => {
          d.close();
          forget(d);
        };
        resolve(d);
      };
      r.onerror = () => {
        clearTimeout(timer);
        reject(r.error);
      };
    });
    dbp.catch(() => {
      dbp = null;
    });
  }
  return dbp;
}


function forget(d: IDBDatabase): void {
  if (conn === d) {
    conn = null;
    dbp = null;
  }
}

async function tx(mode: IDBTransactionMode): Promise<IDBTransaction> {
  const d = await db();
  try {
    return d.transaction(STORE, mode);
  } catch (e) {
    void e;
    forget(d);
    return (await db()).transaction(STORE, mode);
  }
}

export function resetProjectDb(): void {
  dbp = null;
  conn = null;
  closed = false;
}

const done = (t: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error ?? new Error('aborted'));
  });

async function readRaw(): Promise<{ raw: unknown[]; total: number }> {
  const t = await tx('readonly');
  const all = t.objectStore(STORE).getAll();
  const keys = t.objectStore(STORE).getAllKeys();
  await done(t);
  return { raw: all.result as unknown[], total: keys.result.length };
}

export async function readRawProjects(): Promise<unknown[]> {
  return (await readRaw()).raw;
}

export async function readStoredProjects(): Promise<{ projects: Project[]; complete: boolean }> {
  const { raw, total } = await readRaw();
  keepPremigration(raw);
  const projects = raw.map(x => normProject(x, true)).filter((x): x is Project => !!x);
  return { projects, complete: projects.length === total };
}

export async function readProjects(): Promise<Project[]> {
  return (await readStoredProjects()).projects;
}

export async function writeProjects(put: Project[], del: string[], clear = false): Promise<void> {
  if (!put.length && !del.length && !clear) return;
  const t = await tx('readwrite');
  const s = t.objectStore(STORE);
  if (clear) s.clear();
  put.forEach(p => s.put(p, p.id));
  del.forEach(id => s.delete(id));
  await done(t);
}

export class ProjectConflictError extends Error {
  constructor() { super('project changed in another tab'); }
}

export const REVISION_KEY = 'ampli-project-revision';
const TAB_KEY = 'ampli-tab-id';
const TAB_LEFT_KEY = 'ampli-tab-left';
let tab = '';

export function resetTab(): void {
  tab = '';
}

function watchTab(): void {
  const mark = (left: boolean) => {
    try {
      if (left) sessionStorage.setItem(TAB_LEFT_KEY, '1');
      else sessionStorage.removeItem(TAB_LEFT_KEY);
    } catch (e) {
      void e;
    }
  };
  window.addEventListener('pagehide', () => mark(true));
  window.addEventListener('pageshow', () => mark(false));
}

export function tabId(): string {
  if (tab) return tab;
  try {
    const had = sessionStorage.getItem(TAB_LEFT_KEY) ? sessionStorage.getItem(TAB_KEY) : null;
    tab = had ?? crypto.randomUUID();
    sessionStorage.setItem(TAB_KEY, tab);
    sessionStorage.removeItem(TAB_LEFT_KEY);
    watchTab();
  } catch (e) {
    void e;
    tab = crypto.randomUUID();
  }
  return tab;
}

const foreign = (current: string | null, expected: string | null, owner: string): boolean => current !== expected && !current?.startsWith(owner + ':');

export function movedOn(expected: string | null, owner: string): boolean {
  try {
    return foreign(localStorage.getItem(REVISION_KEY), expected, owner);
  } catch (e) {
    void e;
    return false;
  }
}

export const CLEARED_KEY = 'ampli-cleared';
const WRITE_LOCK = 'ampli-project-write';
let closed = false;
export const closeStore = (): void => { closed = true; };
export const storeClosed = (): boolean => closed;

export async function eraseProjects(): Promise<void> {
  const erase = async () => {
    await clearProjects();
    localStorage.setItem(REVISION_KEY, tabId() + ':' + crypto.randomUUID());
  };
  if (typeof navigator !== 'undefined' && navigator.locks?.request) await navigator.locks.request(WRITE_LOCK, erase);
  else await erase();
}

export async function writeProjectsChecked(put: Project[], del: string[], expected: string | null, owner: string): Promise<string | null> {
  const perform = async () => {
    if (closed) return expected;
    const current = localStorage.getItem(REVISION_KEY);
    if (foreign(current, expected, owner)) throw new ProjectConflictError();
    await writeProjects(put, del);
    if (!put.length && !del.length) return expected;
    const revision = owner + ':' + crypto.randomUUID();
    if (putLocal(REVISION_KEY, revision)) return revision;
    localStorage.removeItem(REVISION_KEY);
    return putLocal(REVISION_KEY, revision) ? revision : null;
  };
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request(WRITE_LOCK, perform);
  }
  return perform();
}

export async function clearProjects(): Promise<void> {
  const t = await tx('readwrite');
  t.objectStore(STORE).clear();
  await done(t);
}

export function dropLegacy(): void {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(OLDKEY);
  } catch (e) {
    void e;
  }
}

export function mergeLists(mem: Project[], stored: Project[], order: string[]): Project[] {
  const byId = new Map<string, Project>();
  stored.forEach(p => byId.set(p.id, p));
  mem.forEach(p => byId.set(p.id, p));
  const ids = [...order.filter(id => byId.has(id)), ...mem.map(p => p.id), ...stored.map(p => p.id)];
  return [...new Set(ids)].map(id => byId.get(id) as Project);
}

export function changes(prev: Project[], next: Project[]): { put: Project[]; del: string[] } {
  const before = new Map(prev.map(p => [p.id, p]));
  const ids = new Set(next.map(p => p.id));
  return { put: next.filter(p => before.get(p.id) !== p), del: prev.filter(p => !ids.has(p.id)).map(p => p.id) };
}

export const DELETED_KEY = 'ampli-deleted';

export function deletedIds(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(DELETED_KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch (e) {
    void e;
    return [];
  }
}

const saveDeleted = (ids: string[]): void => {
  try {
    if (ids.length) localStorage.setItem(DELETED_KEY, JSON.stringify(ids));
    else localStorage.removeItem(DELETED_KEY);
  } catch (e) {
    void e;
  }
};

export function markDeleted(ids: string[]): void {
  if (ids.length) saveDeleted([...new Set([...deletedIds(), ...ids])].slice(-200));
}

export function clearDeleted(ids: string[]): void {
  if (!ids.length) return;
  const done = new Set(ids);
  saveDeleted(deletedIds().filter(id => !done.has(id)));
}
