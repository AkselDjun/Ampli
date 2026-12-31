import { afterEach, expect, it, vi } from 'vitest';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import { autoBackup, autoCopies, resetAutoDb } from '../../store/autobackup';
import { getPhoto, photoKeys, putPhoto, resetPhotoCache } from '../../store/photos';

const picture = (): Blob => new Blob(['x'], { type: 'image/jpeg' });
const own = () => [{ ...newProject(blank(), 'Дом'), sample: false }];

const protoOf = (name: string, store: string): Promise<IDBObjectStore> => new Promise((ok, no) => {
  const q = indexedDB.open(name);
  q.onerror = () => no(new Error('open'));
  q.onsuccess = () => {
    ok(Object.getPrototypeOf(q.result.transaction(store).objectStore(store)) as IDBObjectStore);
    q.result.close();
  };
});

const abortAtCommit = async (name: string, store: string): Promise<void> => {
  const proto = await protoOf(name, store);
  const put = proto.put;
  vi.spyOn(proto, 'put').mockImplementation(function (this: IDBObjectStore, v: unknown, k?: IDBValidKey) {
    const r = k === undefined ? put.call(this, v) : put.call(this, v, k);
    const t = this.transaction;
    r.addEventListener('success', () => t.abort());
    return r;
  });
};

const watchOpen = (): { last: IDBDatabase | null } => {
  const real = indexedDB.open.bind(indexedDB);
  const seen: { last: IDBDatabase | null } = { last: null };
  vi.spyOn(indexedDB, 'open').mockImplementation((n: string, v?: number) => {
    const q = real(n, v);
    q.addEventListener('success', () => { seen.last = q.result; });
    return q;
  });
  return seen;
};

afterEach(() => {
  vi.restoreAllMocks();
  resetPhotoCache();
  resetAutoDb();
});

it('фото, которое браузер не дописал, не считается сохранённым', async () => {
  await putPhoto('warm', picture());
  await abortAtCommit('ampli-photos', 'p');
  await expect(putPhoto('lost', picture())).rejects.toBeTruthy();
  vi.restoreAllMocks();
  expect(await getPhoto('lost')).toBeNull();
});

it('фото сохраняются и после того, как браузер закрыл базу', async () => {
  const seen = watchOpen();
  await putPhoto('a', picture());
  seen.last?.close();
  await putPhoto('b', picture());
  expect((await photoKeys()).sort()).toEqual(expect.arrayContaining(['a', 'b']));
});

it('автокопия, которую браузер не дописал, не считается сделанной', async () => {
  await autoBackup(own(), Date.now(), true);
  await abortAtCommit('ampli-autobackup', 'copies');
  expect(await autoBackup(own(), Date.now() + 86_400_000, true)).toBeNull();
});

it('автокопии пишутся и после того, как браузер закрыл базу', async () => {
  const seen = watchOpen();
  await autoCopies();
  seen.last?.close();
  expect(await autoBackup(own(), Date.now(), true)).not.toBeNull();
});
