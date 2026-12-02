import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { App } from '../../ui/App';
import { LockGate, lockNow } from '../../ui/LockGate';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { readRawProjects, saveBoot, writeProjects } from '../../store/storage';
import { LOCK_KEY, createVault, lockMeta, resetVault, saveLockMeta, vaultOpen } from '../../store/vault';
import { flushSaves } from '../stored';
import { byLabel, change, toastText } from './util';

vi.setConfig({ testTimeout: 60000 });

const settle = () => act(async () => { await new Promise(r => setTimeout(r, 50)); });
const lockScreen = () => document.querySelector('main.lock') as HTMLElement | null;
const fromOtherTab = (value: string | null) => act(() => { window.dispatchEvent(new StorageEvent('storage', { key: LOCK_KEY, newValue: value })); });
const openWith = async (pass: string) => {
  fireEvent.change(document.querySelector('#lockPass') as HTMLInputElement, { target: { value: pass } });
  fireEvent.click(Array.from(lockScreen()?.querySelectorAll('button') ?? []).find(b => b.textContent === 'Открыть') as HTMLElement);
  await waitFor(() => expect(lockScreen()).toBeNull(), { timeout: 15000 });
};

const start = async () => {
  const a = newProject({ ...sample(), sample: false }, 'Первый');
  await writeProjects([a], []);
  saveBoot(a, [a.id]);
  render(<LockGate><App /></LockGate>);
  await settle();
};

const lockInOtherTab = async () => {
  saveLockMeta(await createVault('pass', 'AAAA-BBBB-CCCC-DDDD-EEEE'));
  resetVault();
};

describe('lock switched in another tab', () => {
  it('locks this tab too and saves the held edit after the password', async () => {
    await start();
    await lockInOtherTab();
    fireEvent.click(document.querySelector('.col-list .row') as HTMLElement);
    change(byLabel(document, 'Название группы'), 'Правка во второй вкладке');
    flushSaves();
    await settle();
    expect(toastText()).not.toContain('закончилось место');
    expect(JSON.stringify(await readRawProjects())).not.toContain('Правка во второй вкладке');
    fromOtherTab(localStorage.getItem(LOCK_KEY));
    await waitFor(() => expect(lockScreen()?.textContent).toContain('Замок включили в другой вкладке'));
    expect(Array.from(document.body.children).some(el => (el as HTMLElement).inert)).toBe(true);
    await openWith('pass');
    await waitFor(async () => expect(JSON.stringify(await readRawProjects())).toContain('Правка во второй вкладке'));
    expect(localStorage.getItem('ampli-boot')).toContain('"vault"');
  });

  it('opens this tab again when the lock is turned off in another tab', async () => {
    await start();
    await lockInOtherTab();
    fromOtherTab(localStorage.getItem(LOCK_KEY));
    await waitFor(() => expect(lockScreen()).not.toBeNull());
    localStorage.removeItem(LOCK_KEY);
    fromOtherTab(null);
    await waitFor(() => expect(lockScreen()).toBeNull());
    expect(Array.from(document.body.children).some(el => (el as HTMLElement).inert)).toBe(false);
    expect(document.body.textContent).toContain('Первый');
  });

  it('forgets a stale key when another tab locks with a new one', async () => {
    await start();
    await lockInOtherTab();
    fromOtherTab(localStorage.getItem(LOCK_KEY));
    await openWith('pass');
    expect(vaultOpen()).toBe(true);
    const m = lockMeta();
    if (!m) throw new Error('no lock');
    saveLockMeta({ ...m, rec: { ...m.rec, data: btoa('other key') } });
    fromOtherTab(localStorage.getItem(LOCK_KEY));
    await waitFor(() => expect(lockScreen()).not.toBeNull());
    expect(vaultOpen()).toBe(false);
  });

  it('drops the key on lock now', async () => {
    await start();
    await lockInOtherTab();
    fromOtherTab(localStorage.getItem(LOCK_KEY));
    await openWith('pass');
    act(() => lockNow());
    await waitFor(() => expect(lockScreen()).not.toBeNull());
    await waitFor(() => expect(vaultOpen()).toBe(false));
    expect(lockScreen()?.textContent).not.toContain('другой вкладке');
    await openWith('pass');
    expect(vaultOpen()).toBe(true);
  });
});
