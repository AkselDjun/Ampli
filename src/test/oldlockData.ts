import { sealParts } from '../core/crypto';

const toB64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
const aad = (id: string) => new TextEncoder().encode('ampli-vault-v1:' + id);

export interface OldVault {
  seal: (o: unknown, id: string) => Promise<{ vault: 1; iv: Uint8Array<ArrayBuffer>; data: Uint8Array<ArrayBuffer> }>;
  sealBytes: (b: Uint8Array<ArrayBuffer>, id: string) => Promise<{ vault: 1; iv: Uint8Array<ArrayBuffer>; data: Uint8Array<ArrayBuffer> }>;
  sealText: (o: unknown, id: string) => Promise<string>;
}

const wrap = async (raw: Uint8Array<ArrayBuffer>, secret: string, iter: number) => {
  const { salt, iv, data } = await sealParts(raw, secret, iter);
  return { salt: toB64(salt), iv: toB64(iv), data: toB64(data) };
};

export async function oldVault(password: string, code: string, extra: Record<string, unknown> = {}): Promise<OldVault> {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  localStorage.setItem('ampli-lock', JSON.stringify({ v: 1, iter: 100000, pass: await wrap(raw, password, 100000), rec: await wrap(raw, code, 100000), ...extra }));
  const key = await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt']);
  const sealBytes = async (bytes: Uint8Array<ArrayBuffer>, id: string) => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(id) }, key, bytes));
    return { vault: 1 as const, iv, data };
  };
  const seal = (o: unknown, id: string) => sealBytes(new TextEncoder().encode(JSON.stringify(o)), id);
  const sealText = async (o: unknown, id: string) => {
    const r = await seal(o, id);
    return JSON.stringify({ vault: 1, iv: toB64(r.iv), data: toB64(r.data) });
  };
  return { seal, sealBytes, sealText };
}

const put = async (name: string, entries: [string, unknown][]): Promise<void> => {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('p');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  await new Promise<void>((resolve, reject) => {
    const t = db.transaction('p', 'readwrite');
    entries.forEach(([id, v]) => t.objectStore('p').put(v, id));
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
  db.close();
};

export const putRawProjects = (entries: [string, unknown][]) => put('ampli-projects', entries);
export const putRawPhotos = (entries: [string, unknown][]) => put('ampli-photos', entries);
