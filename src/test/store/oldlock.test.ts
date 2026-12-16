import { describe, expect, it, vi } from 'vitest';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { BOOT_KEY, loadBoot, readStoredProjects, resetProjectDb } from '../../store/storage';
import { getPhoto, resetPhotoCache } from '../../store/photos';
import { LIB_KEY, loadLib } from '../../store/lib';
import { LOCK_KEY, WrongPassword, oldLockPresent, removeOldLock } from '../../store/oldlock';
import { oldVault, putRawPhotos, putRawProjects } from '../oldlockData';

vi.setConfig({ testTimeout: 60000 });

const CODE = 'ABCD-EFGH-JKLM-NPQR-STUV';
const project = (name: string) => ({ ...newProject({ ...sample(), sample: false }, name), client: 'Ковалёв' });

const lockedDevice = async (extra: Record<string, unknown> = {}) => {
  const a = project('Квартира Ковалёва');
  const b = project('Дача');
  const v = await oldVault('пароль', CODE, extra);
  await putRawProjects([[a.id, await v.seal(a, 'p:' + a.id)], [b.id, b]]);
  await putRawPhotos([['ph1', { type: 'image/png', sealed: await v.sealBytes(new Uint8Array([1, 2, 3]), 'f:ph1') }]]);
  localStorage.setItem(BOOT_KEY, await v.sealText({ schema: 6, cur: a.id, order: [a.id, b.id], project: a }, 'boot'));
  localStorage.setItem(LIB_KEY, await v.sealText({ brand: { kind: 'ip', name: 'Ковалёв Олег' } }, 'lib'));
  resetProjectDb();
  resetPhotoCache();
  return { a, b };
};

const names = async () => (await readStoredProjects()).projects.map(p => p.name).sort();

describe('removing the old device lock', () => {
  it('decrypts projects, photos, the current project and my data with the password', async () => {
    const { a } = await lockedDevice();
    expect(oldLockPresent()).toBe(true);
    expect(await names()).toEqual(['Дача']);
    await removeOldLock('пароль');
    expect(localStorage.getItem(LOCK_KEY)).toBeNull();
    expect(oldLockPresent()).toBe(false);
    const stored = await readStoredProjects();
    expect(stored.complete).toBe(true);
    expect(stored.projects.map(p => p.name).sort()).toEqual(['Дача', 'Квартира Ковалёва']);
    const blob = await getPhoto('ph1');
    expect(blob?.type).toBe('image/png');
    expect(Array.from(new Uint8Array(await (blob as Blob).arrayBuffer()))).toEqual([1, 2, 3]);
    const boot = loadBoot();
    expect(boot.source).toBe('boot');
    expect(boot.cur).toBe(a.id);
    expect(localStorage.getItem(BOOT_KEY)).not.toContain('"vault"');
    expect(loadLib().brand.name).toBe('Ковалёв Олег');
  });

  it('opens with the recovery code typed in any case and without dashes', async () => {
    await lockedDevice();
    await removeOldLock(' abcd efgh jklm npqr stuv ', true);
    expect(oldLockPresent()).toBe(false);
    expect(await names()).toEqual(['Дача', 'Квартира Ковалёва']);
  });

  it('keeps everything locked after a wrong password or code', async () => {
    await lockedDevice();
    await expect(removeOldLock('не тот')).rejects.toBeInstanceOf(WrongPassword);
    await expect(removeOldLock('AAAA-AAAA-AAAA-AAAA-AAAA', true)).rejects.toBeInstanceOf(WrongPassword);
    expect(oldLockPresent()).toBe(true);
    expect(await names()).toEqual(['Дача']);
    expect(localStorage.getItem(LIB_KEY)).toMatch(/^\{"vault"/);
  });

  it('finishes a lock that was being switched on or off when the page closed', async () => {
    await lockedDevice({ off: true, pending: true });
    await removeOldLock('пароль');
    expect(oldLockPresent()).toBe(false);
    expect(await names()).toEqual(['Дача', 'Квартира Ковалёва']);
  });

  it('drops a damaged lock record without asking for a password', () => {
    localStorage.setItem(LOCK_KEY, '{"v":1');
    expect(oldLockPresent()).toBe(false);
    expect(localStorage.getItem(LOCK_KEY)).toBeNull();
  });
});
