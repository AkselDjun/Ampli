import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('../../core/flags', async real => ({ ...await real<object>(), PWA_ENABLED: false }));
import { render } from '@testing-library/react';
import { retirePwa, resetPwa } from '../../ui/pwa';

const setSw = (v: unknown) => Object.defineProperty(navigator, 'serviceWorker', { value: v, configurable: true });
const setCaches = (v: unknown) => Object.defineProperty(globalThis, 'caches', { value: v, configurable: true, writable: true });

afterEach(() => {
  setSw(undefined);
  setCaches(undefined);
  resetPwa();
});

describe('PWA switched off', () => {
  it('hides the offline card in my data', async () => {
    const { App } = await import('../../ui/App');
    const { click, dlg, openProjects } = await import('../ui/util');
    render(<App />);
    openProjects();
    click(dlg('Проекты'), 'Файл и примеры');
    click(dlg('Проекты'), /\|Мои данные/);
    click(dlg('Мои данные'), /\|Вид и версия/);
    expect(dlg('Мои данные').textContent).toContain('О программе');
    expect(dlg('Мои данные').textContent).not.toContain('Работа без интернета');
  });
  it('keeps automatic copies out of the projects menu', async () => {
    const { App } = await import('../../ui/App');
    const { click, dlg, openProjects } = await import('../ui/util');
    const { act } = await import('@testing-library/react');
    render(<App />);
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    openProjects();
    const d = dlg('Проекты');
    click(d, 'Файл и примеры');
    expect(d.textContent).toContain('Сохранить резервную копию');
    expect(d.textContent).not.toContain('Автокопии');
  });
  it('unregisters service workers and removes only workbox caches', async () => {
    const unregister = vi.fn(() => Promise.resolve(true));
    const broken = vi.fn(() => Promise.reject(new Error('x')));
    setSw({ getRegistrations: () => Promise.resolve([{ unregister }, { unregister: broken }]) });
    const del = vi.fn(() => Promise.resolve(true));
    setCaches({ keys: () => Promise.resolve(['workbox-precache-v2-x', 'other']), delete: del });
    await retirePwa();
    expect(unregister).toHaveBeenCalledTimes(1);
    expect(broken).toHaveBeenCalledTimes(1);
    expect(del).toHaveBeenCalledTimes(1);
    expect(del).toHaveBeenCalledWith('workbox-precache-v2-x');
  });
  it('copes with failing or missing service worker and cache APIs', async () => {
    setSw({ getRegistrations: () => Promise.reject(new Error('x')) });
    setCaches({ keys: () => Promise.reject(new Error('x')), delete: vi.fn() });
    await expect(retirePwa()).resolves.toBeUndefined();
    setSw({});
    setCaches(undefined);
    await expect(retirePwa()).resolves.toBeUndefined();
  });
});
