import { nid } from '../core/ids';
import { openBase } from './idb';

const DB_NAME = 'ampli-photos';
const STORE = 'p';

interface Rec {
  type: string;
  data?: ArrayBuffer;
}

const toRec = async (blob: Blob): Promise<Rec> => ({ type: blob.type || 'image/jpeg', data: await blob.arrayBuffer() });

const fromRec = (rec: Rec): Blob | null => (rec.data ? new Blob([rec.data], { type: rec.type }) : null);

const base = openBase(DB_NAME, d => { d.createObjectStore(STORE); });
const run = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => base.run(STORE, mode, fn);

export async function putPhoto(id: string, blob: Blob): Promise<void> {
  const rec = await toRec(blob);
  await run('readwrite', s => s.put(rec, id));
}

export async function putPhotos(items: Map<string, Blob>): Promise<void> {
  if (!items.size) return;
  const records = await Promise.all([...items].map(async ([id, blob]) => [id, await toRec(blob)] as const));
  await base.all(STORE, 'readwrite', s => { records.forEach(([id, rec]) => s.put(rec, id)); });
}

export async function copyPhotos(ids: Iterable<string>): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const blobs = new Map<string, Blob>();
  for (const id of ids) {
    const blob = await getPhoto(id);
    if (!blob) continue;
    out[id] = nid();
    blobs.set(out[id], blob);
  }
  await putPhotos(blobs);
  return out;
}

export async function getPhoto(id: string): Promise<Blob | null> {
  const rec = await run<Rec | undefined>('readonly', s => s.get(id));
  return rec ? fromRec(rec) : null;
}

export async function delPhoto(id: string): Promise<void> {
  await run('readwrite', s => s.delete(id));
}

export async function photoKeys(): Promise<string[]> {
  const k = await run<IDBValidKey[]>('readonly', s => s.getAllKeys());
  return k.map(String);
}

export async function gcPhotos(keep: Set<string>, from?: Promise<string[]>): Promise<number> {
  const keys = await (from ?? photoKeys());
  const drop = keys.filter(k => !keep.has(k));
  await Promise.all(drop.map(delPhoto));
  return drop.length;
}

const urls = new Map<string, string>();

export async function photoUrl(id: string): Promise<string | null> {
  const have = urls.get(id);
  if (have) return have;
  const b = await getPhoto(id);
  if (!b) return null;
  const u = URL.createObjectURL(b);
  urls.set(id, u);
  return u;
}

export function forgetPhotoUrl(id: string): void {
  const u = urls.get(id);
  if (u) URL.revokeObjectURL(u);
  urls.delete(id);
}

export function resetPhotoCache(): void {
  urls.forEach(u => URL.revokeObjectURL(u));
  urls.clear();
  base.reset();
}
