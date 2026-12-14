import { describe, expect, it } from 'vitest';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { resetProjectDb } from '../../store/storage';
import { resetPhotoCache } from '../../store/photos';
import { forgetKey, newRecoveryCode, resetVault, unlockVault } from '../../store/vault';
import { disableLock, enableLock } from '../../store/lock';
import { LIB_KEY, emptyLib, libIdle, libReducer, loadLib, prepareLockedLib, resetLibStore, saveLib } from '../../store/lib';
import type { Lib } from '../../store/lib';

const project = () => newProject({ ...sample(), sample: false }, 'Объект');

const mine = (): Lib => {
  let l = libReducer(emptyLib(), { t: 'brand', field: 'name', value: 'Ковалёв Андрей Сергеевич' });
  l = libReducer(l, { t: 'brand', field: 'unp', value: '190000000' });
  return libReducer(l, { t: 'price', name: 'Автомат C16', value: '7' });
};

const restart = () => {
  resetVault();
  resetProjectDb();
  resetPhotoCache();
  resetLibStore();
};

describe('My data under the device lock', () => {
  it('is encrypted when the lock turns on and opens only after unlocking', async () => {
    expect(saveLib(mine())).toBe(true);
    expect(localStorage.getItem(LIB_KEY)).toContain('Ковалёв');
    const a = project();
    await enableLock('пароль', newRecoveryCode(), [a], a.id, [a.id]);
    const raw = localStorage.getItem(LIB_KEY) ?? '';
    expect(raw).toMatch(/^\{"vault"/);
    expect(raw).not.toContain('Ковалёв');
    expect(raw).not.toContain('190000000');

    restart();
    const blind = loadLib();
    expect(blind.brand.name).toBe('');
    expect(saveLib(blind)).toBe(false);
    expect(localStorage.getItem(LIB_KEY)).toBe(raw);

    await unlockVault('пароль');
    await prepareLockedLib();
    const back = loadLib();
    expect(back.brand.name).toBe('Ковалёв Андрей Сергеевич');
    expect(back.prices['Автомат C16']).toBe(7);
  });

  it('keeps saving encrypted while the lock is on', async () => {
    const a = project();
    await enableLock('p', newRecoveryCode(), [a], a.id, [a.id]);
    expect(saveLib(mine())).toBe(true);
    await libIdle();
    const raw = localStorage.getItem(LIB_KEY) ?? '';
    expect(raw).toMatch(/^\{"vault"/);
    expect(raw).not.toContain('Ковалёв');
  });

  it('holds changes made without the key and writes them after unlocking', async () => {
    const a = project();
    await enableLock('p', newRecoveryCode(), [a], a.id, [a.id]);
    await libIdle();
    const before = localStorage.getItem(LIB_KEY);
    forgetKey();
    expect(saveLib(mine())).toBe(true);
    await libIdle();
    expect(localStorage.getItem(LIB_KEY)).toBe(before);
    await unlockVault('p');
    await libIdle();
    expect(localStorage.getItem(LIB_KEY)).not.toBe(before);
    restart();
    await unlockVault('p');
    await prepareLockedLib();
    expect(loadLib().brand.name).toBe('Ковалёв Андрей Сергеевич');
  });

  it('turns back into plain data when the lock is switched off', async () => {
    saveLib(mine());
    const a = project();
    await enableLock('p', newRecoveryCode(), [a], a.id, [a.id]);
    await disableLock('p', [a], a.id, [a.id]);
    const raw = localStorage.getItem(LIB_KEY) ?? '';
    expect(raw).toContain('Ковалёв');
    restart();
    expect(loadLib().prices['Автомат C16']).toBe(7);
    expect(saveLib(mine())).toBe(true);
  });
});
