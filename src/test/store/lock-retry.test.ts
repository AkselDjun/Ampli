import { afterEach, describe, expect, it, vi } from 'vitest';
import { IDBObjectStore } from 'fake-indexeddb';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { BOOT_KEY, KEY, readProjects, resetProjectDb, saveStore, writeProjects } from '../../store/storage';
import { getPhoto, putPhoto, resetPhotoCache } from '../../store/photos';
import { LockUnfinished, enableLock } from '../../store/lock';
import { lockEnabled, lockMeta, lockPresent, lockVault, resetVault, unlockVault, vaultOpen } from '../../store/vault';

const project = (name: string) => newProject({ ...sample(), sample: false }, name);
const jpeg = (...b: number[]) => new Blob([new Uint8Array(b)], { type: 'image/jpeg' });
const bytes = async (b: Blob | null) => (b ? Array.from(new Uint8Array(await b.arrayBuffer())) : null);
const CODE = 'AAAA-BBBB-CCCC-DDDD-EEEE';

const failPut = (id: string, times: number) => {
  const orig = IDBObjectStore.prototype.put;
  let n = 0;
  return vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['put']>) {
    if (this.name === 'p' && args[1] === id && n++ < times) throw new DOMException('quota', 'QuotaExceededError');
    return orig.apply(this, args);
  });
};

const restart = () => {
  resetVault();
  resetProjectDb();
  resetPhotoCache();
};

afterEach(() => vi.restoreAllMocks());

describe('lock that fails half way', () => {
  it('rolls back to plain data, keeps every photo and lets the user try again', async () => {
    const a = project('A');
    await writeProjects([a], []);
    saveStore({ cur: a.id, list: [a] });
    await putPhoto('ph1', jpeg(1, 2, 3));
    await putPhoto('ph2', jpeg(4, 5, 6));
    const spy = failPut('ph2', 1);
    await expect(enableLock('one', CODE, [a], a.id, [a.id])).rejects.toBeTruthy();
    spy.mockRestore();
    expect(lockPresent()).toBe(false);
    expect(lockEnabled()).toBe(false);
    expect(vaultOpen()).toBe(false);
    expect(localStorage.getItem(KEY)).not.toBeNull();
    expect(localStorage.getItem(BOOT_KEY)).not.toContain('"vault"');
    expect(await bytes(await getPhoto('ph1'))).toEqual([1, 2, 3]);
    expect(await bytes(await getPhoto('ph2'))).toEqual([4, 5, 6]);
    expect((await readProjects()).map(p => p.name)).toEqual(['A']);

    await enableLock('two', CODE, [a], a.id, [a.id]);
    restart();
    await unlockVault('two');
    expect(await bytes(await getPhoto('ph1'))).toEqual([1, 2, 3]);
    expect(await bytes(await getPhoto('ph2'))).toEqual([4, 5, 6]);
    expect((await readProjects()).map(p => p.name)).toEqual(['A']);
  });

  it('finishes the rollback with the same key before a new attempt when it broke too', async () => {
    const a = project('A');
    await writeProjects([a], []);
    await putPhoto('ph1', jpeg(1, 2, 3));
    await putPhoto('ph2', jpeg(4, 5, 6));
    const spy = failPut('ph2', 2);
    await expect(enableLock('one', CODE, [a], a.id, [a.id])).rejects.toBeInstanceOf(LockUnfinished);
    spy.mockRestore();
    expect(lockEnabled()).toBe(false);
    expect(lockMeta()?.pending).toBe(true);

    await enableLock('two', 'FFFF-GGGG-HHHH-JJJJ-KKKK', [a], a.id, [a.id]);
    expect(lockMeta()?.pending).toBeFalsy();
    restart();
    await unlockVault('two');
    expect(await bytes(await getPhoto('ph1'))).toEqual([1, 2, 3]);
    expect(await bytes(await getPhoto('ph2'))).toEqual([4, 5, 6]);
  });

  it('refuses to make a second key while data is still sealed with a key it does not have', async () => {
    const a = project('A');
    await writeProjects([a], []);
    await putPhoto('ph1', jpeg(1, 2, 3));
    const spy = failPut('ph1', 2);
    await expect(enableLock('one', CODE, [a], a.id, [a.id])).rejects.toBeInstanceOf(LockUnfinished);
    spy.mockRestore();
    restart();
    await expect(enableLock('two', CODE, [a], a.id, [a.id])).rejects.toBeTruthy();
    await unlockVault('one');
    await enableLock('two', CODE, [a], a.id, [a.id]);
    restart();
    await unlockVault('two');
    expect(await bytes(await getPhoto('ph1'))).toEqual([1, 2, 3]);
  });
});

describe('lock now', () => {
  it('drops the data key from memory', async () => {
    const a = project('A');
    await enableLock('p', CODE, [a], a.id, [a.id]);
    expect(vaultOpen()).toBe(true);
    await lockVault();
    expect(vaultOpen()).toBe(false);
    await expect(writeProjects([a], [])).rejects.toThrow('vault locked');
    expect(await getPhoto('nope')).toBeNull();
  });
});
