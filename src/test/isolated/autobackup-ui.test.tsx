import { describe, expect, it, vi } from 'vitest';

vi.mock('../../core/flags', async real => ({ ...await real<object>(), PWA_ENABLED: true }));
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { App } from '../../ui/App';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { KEY } from '../../store/storage';
import { AUTO_BACKUP_DELAY_MS } from '../../app/useProjectPersistence';
import { autoBackup, autoCopies } from '../../store/autobackup';
import { lastBackup } from '../../store/backup';
import { currentToast } from '../../ui/toast';
import { btn, click, dlg, isOpen, openProjects, toastText } from '../ui/util';

vi.setConfig({ testTimeout: 60000 });

const project = (name: string) => ({ ...newProject({ ...sample(), sample: false }, name) });
const seed = (...list: ReturnType<typeof project>[]) => localStorage.setItem(KEY, JSON.stringify({ cur: list[0].id, list }));
const settle = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const setPicker = (v: unknown) => Object.defineProperty(window, 'showDirectoryPicker', { value: v, configurable: true, writable: true });

const folder = (perm: { now: 'granted' | 'prompt'; asked?: 'granted' | 'prompt' }) => {
  const files = new Map<string, string>();
  return {
    files,
    handle: {
      name: 'Копии',
      queryPermission: async () => perm.now,
      requestPermission: async () => { perm.now = perm.asked ?? perm.now; return perm.now; },
      getFileHandle: async (name: string) => ({ createWritable: async () => ({ write: async (t: string) => { files.set(name, t); }, close: async () => undefined }) }),
      removeEntry: async (name: string) => { files.delete(name); },
      keys: async function* () { yield* [...files.keys()]; }
    }
  };
};

const openAuto = async () => {
  openProjects();
  const d = dlg('Проекты');
  click(d, 'Файл и примеры');
  click(d, /\|Автокопии/);
  await waitFor(() => expect(isOpen('Автокопии')).toBe(true));
  await settle();
  return dlg('Автокопии');
};

describe('automatic backup with PWA switched on', () => {
  it('saves a copy in the background after changes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      seed(project('Квартира'));
      render(<App />);
      await settle();
      expect(await autoCopies()).toEqual([]);
      await act(async () => { vi.advanceTimersByTime(AUTO_BACKUP_DELAY_MS); });
      await vi.waitFor(async () => expect(await autoCopies()).toHaveLength(1));
      expect(lastBackup()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('asks once to allow writing to the folder and then writes the copy there', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const f = folder({ now: 'prompt', asked: 'granted' });
      setPicker(async () => f.handle);
      const { chooseFolder } = await import('../../store/autobackup');
      await chooseFolder();
      seed(project('Квартира'));
      render(<App />);
      await settle();
      await act(async () => { vi.advanceTimersByTime(AUTO_BACKUP_DELAY_MS); });
      await vi.waitFor(() => expect(currentToast()?.label).toBe('Разрешить'));
      await act(async () => { currentToast()?.run?.(); });
      await vi.waitFor(() => expect(toastText()).toBe('Автокопия записана в папку'));
      expect(f.files.size).toBe(1);
      expect(lastBackup()).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
      setPicker(undefined);
    }
  });

  it('lists copies, restores deleted projects and downloads a copy', async () => {
    const a = project('Квартира');
    const b = project('Дом');
    seed(a, b);
    await autoBackup([a, b]);
    render(<App />);
    await settle();
    let d = await openAuto();
    expect(d.textContent).toContain('Копии в браузере');
    expect(d.textContent).not.toContain('Папка на компьютере');
    const row = d.querySelector('.abk-list li') as HTMLElement;
    expect(row.textContent).toMatch(/^Сегодня, \d\d:\d\d2 проекта · \d+ КБ/);
    click(row, 'Скачать');
    expect(URL.createObjectURL).toBeDefined();
    click(d, 'Готово');
    await settle();
    openProjects();
    const p = dlg('Проекты');
    click(p, /^Действия: Дом/);
    click(p, 'Удалить…');
    click(dlg('Удалить проект?'), 'Удалить проект');
    await settle();
    click(p, 'Файл и примеры');
    click(p, /\|Автокопии/);
    await waitFor(() => expect(isOpen('Автокопии')).toBe(true));
    await settle();
    d = dlg('Автокопии');
    const r = d.querySelector('.abk-list li') as HTMLElement;
    click(r, 'Вернуть удалённые');
    click(r, 'Вернуть? Нажмите ещё раз');
    await waitFor(() => expect(toastText()).toBe('Восстановлено проектов: 1'));
  });

  it('makes a copy on request and offers a folder where the browser supports it', async () => {
    const f = folder({ now: 'granted' });
    setPicker(async () => f.handle);
    try {
      seed(project('Квартира'));
      render(<App />);
      await settle();
      const d = await openAuto();
      expect(d.textContent).toContain('Первая копия появится');
      click(d, 'Выбрать папку');
      await waitFor(() => expect(d.textContent).toContain('Копии сохраняются в папку «Копии»'));
      await waitFor(() => expect(d.querySelectorAll('.abk-list li')).toHaveLength(1));
      expect(f.files.size).toBe(1);
      click(d, 'Не сохранять в папку');
      click(d, 'Не сохранять? Нажмите ещё раз');
      await waitFor(() => expect(btn(d, 'Выбрать папку')).toBeTruthy());
      fireEvent.click(btn(d, 'Сохранить копию сейчас'));
      await waitFor(() => expect(toastText()).toBe('Копия сохранена в браузере'));
    } finally {
      setPicker(undefined);
    }
  });
});
