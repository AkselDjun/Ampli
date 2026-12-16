import { MIN_ITER, WrongPassword, openParts } from '../core/crypto';
import { BOOT_KEY, DB_NAME } from './storage';
import { LIB_KEY } from './lib';

export { WrongPassword };

export const LOCK_KEY = 'ampli-lock';
const AAD_PREFIX = 'ampli-vault-v1:';
const PHOTO_DB = 'ampli-photos';
const STORE = 'p';

interface Wrapped {
  salt: string;
  iv: string;
  data: string;
}

interface LockMeta {
  v: 1;
  iter: number;
  pass: Wrapped;
  rec: Wrapped;
}

interface SealedRecord {
  vault: 1;
  iv: Uint8Array<ArrayBuffer>;
  data: Uint8Array<ArrayBuffer>;
}

const fromB64 = (s: string): Uint8Array<ArrayBuffer> => {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

const isWrapped = (o: unknown): o is Wrapped => !!o && typeof o === 'object' && ['salt', 'iv', 'data'].every(k => typeof (o as Record<string, unknown>)[k] === 'string');

function lockMeta(): LockMeta | null {
  try {
    const o = JSON.parse(localStorage.getItem(LOCK_KEY) ?? 'null') as Partial<LockMeta> | null;
    if (!o || o.v !== 1 || typeof o.iter !== 'number' || !isWrapped(o.pass) || !isWrapped(o.rec)) return null;
    return o as LockMeta;
  } catch (e) {
    void e;
    return null;
  }
}

export function oldLockPresent(): boolean {
  try {
    if (localStorage.getItem(LOCK_KEY) === null) return false;
  } catch (e) {
    void e;
    return false;
  }
  if (lockMeta()) return true;
  localStorage.removeItem(LOCK_KEY);
  return false;
}

export const normCode = (code: string): string => {
  const c = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.match(/.{1,4}/g)?.join('-') ?? c;
};

const isSealedRecord = (o: unknown): o is SealedRecord =>
  !!o && typeof o === 'object' && (o as { vault?: unknown }).vault === 1 && ArrayBuffer.isView((o as { iv?: unknown }).iv) && ArrayBuffer.isView((o as { data?: unknown }).data);

const isSealedText = (r: string | null): r is string => !!r && r.trimStart().startsWith('{"vault"');

const aad = (id: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(AAD_PREFIX + id);

const openRecord = async (key: CryptoKey, rec: SealedRecord, id: string): Promise<Uint8Array<ArrayBuffer>> =>
  new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv, additionalData: aad(id) }, key, rec.data));

const toJson = (bytes: Uint8Array<ArrayBuffer>): unknown => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));

async function openText(key: CryptoKey, text: string, id: string): Promise<string> {
  const o = JSON.parse(text) as { vault?: unknown; iv?: unknown; data?: unknown };
  if (o.vault !== 1 || typeof o.iv !== 'string' || typeof o.data !== 'string') throw new Error('invalid sealed text');
  return JSON.stringify(toJson(await openRecord(key, { vault: 1, iv: fromB64(o.iv), data: fromB64(o.data) }, id)));
}

async function keyOf(meta: LockMeta, secret: string, byCode: boolean): Promise<CryptoKey> {
  const w = byCode ? meta.rec : meta.pass;
  const raw = await openParts({ salt: fromB64(w.salt), iv: fromB64(w.iv), data: fromB64(w.data) }, byCode ? normCode(secret) : secret, byCode ? MIN_ITER : meta.iter);
  try {
    return await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['decrypt']);
  } finally {
    raw.fill(0);
  }
}

const openDb = (name: string): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('no indexedDB'));
      return;
    }
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

const done = (t: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error ?? new Error('aborted'));
  });

async function rewriteDb(name: string, open: (id: string, rec: unknown) => Promise<unknown>): Promise<void> {
  const d = await openDb(name);
  try {
    const t = d.transaction(STORE, 'readonly');
    const all = t.objectStore(STORE).getAll();
    const keys = t.objectStore(STORE).getAllKeys();
    await done(t);
    const plain: [IDBValidKey, unknown][] = [];
    for (const [i, rec] of (all.result as unknown[]).entries()) {
      const id = keys.result[i];
      const next = await open(String(id), rec).catch(() => undefined);
      if (next !== undefined) plain.push([id, next]);
    }
    if (!plain.length) return;
    const w = d.transaction(STORE, 'readwrite');
    plain.forEach(([id, rec]) => w.objectStore(STORE).put(rec, id));
    await done(w);
  } finally {
    d.close();
  }
}

async function rewriteText(key: CryptoKey, storageKey: string, id: string): Promise<void> {
  const raw = localStorage.getItem(storageKey);
  if (!isSealedText(raw)) return;
  try {
    localStorage.setItem(storageKey, await openText(key, raw, id));
  } catch (e) {
    void e;
  }
}

export async function removeOldLock(secret: string, byCode = false): Promise<void> {
  const meta = lockMeta();
  if (!meta) {
    localStorage.removeItem(LOCK_KEY);
    return;
  }
  const key = await keyOf(meta, secret, byCode);
  await rewriteDb(DB_NAME, async (id, rec) => (isSealedRecord(rec) ? toJson(await openRecord(key, rec, 'p:' + id)) : undefined));
  await rewriteDb(PHOTO_DB, async (id, rec) => {
    const r = rec as { type?: unknown; sealed?: unknown } | null;
    if (!r || !isSealedRecord(r.sealed)) return undefined;
    return { type: typeof r.type === 'string' ? r.type : 'image/jpeg', data: (await openRecord(key, r.sealed, 'f:' + id)).buffer };
  });
  await rewriteText(key, BOOT_KEY, 'boot');
  await rewriteText(key, LIB_KEY, 'lib');
  localStorage.removeItem(LOCK_KEY);
}
