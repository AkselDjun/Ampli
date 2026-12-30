import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { currentToast } from '../../ui/toast';
import { canShareProject, shareProjectFile } from '../../ui/projectFile';
import { useWakeLock } from '../../ui/wakeLock';
import { blank, mkLine } from '../../core/templates';
import { newProject } from '../../core/project';
import type { Line, Project } from '../../core/types';
import { KEY } from '../../store/storage';
import { stored } from '../stored';
import { byLabel, change, wide } from './util';
import { sampleProject } from '../demo';

const seed = (lines: Line[], cfg: Partial<Project['cfg']> = {}): Project => {
  const p = newProject({ ...blank(), lines, cfg: { ...blank().cfg, ...cfg } }, 'Объект');
  localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
  return p;
};
const typical = (): Line => ({ ...mkLine('Розетки', 'socket', 15, [['Чайник', 2000, 1]]), lenTyp: true });
const heater = (): Line => mkLine('Обогрев', 'power', 5, [['Обогреватель', 3000, 1]]);
const editor = () => screen.getByLabelText('Редактор группы');

afterEach(() => { vi.unstubAllGlobals(); });

describe('typical length', () => {
  it('is marked in the list and the card until it is confirmed', () => {
    wide(true);
    seed([typical()]);
    render(<App />);
    expect(document.querySelector('.rows .row')?.textContent).toContain('≈');
    expect(editor()).toHaveTextContent('Длина типовая, не измерена');
    fireEvent.click(within(editor()).getByRole('tab', { name: 'Линия и аппарат' }));
    fireEvent.click(within(editor()).getByRole('button', { name: /^Подтвердить 15/ }));
    expect(editor()).not.toHaveTextContent('Длина типовая');
    expect(document.querySelector('.rows .row')?.textContent).not.toContain('≈');
    expect(stored().list[0].lines[0]).toMatchObject({ len: 15 });
    expect(stored().list[0].lines[0].lenTyp).toBeUndefined();
  });
});

describe('next step', () => {
  it('leads to the network settings when the allocated power is exceeded', async () => {
    wide(true);
    seed([heater(), { ...heater(), id: 'h2' }], { alloc: 3, ko: 1 });
    render(<App />);
    const strip = await screen.findByRole('region', { name: 'Сводка проекта' });
    await waitFor(() => expect(strip).toHaveTextContent(/Мощность больше выделенной на 3 кВт/));
    expect(strip).not.toHaveTextContent('Нарушений нет');
    fireEvent.click(within(strip).getByRole('button', { name: 'Параметры сети' }));
    await waitFor(() => expect(screen.getByRole('region', { name: 'Параметры сети' })).toBeVisible());
  });
});

describe('new project', () => {
  it('asks for the simultaneity factor and uses the answer', async () => {
    wide(true);
    render(<App />);
    fireEvent.click(document.querySelector('.pj-btn') as HTMLElement);
    fireEvent.click(await screen.findByRole('button', { name: /^Новый проект/ }));
    const np = await screen.findByRole('dialog', { name: 'Новый проект' });
    const ko = () => byLabel(np, 'Коэффициент одновременности');
    expect(ko().value).toBe('0,4');
    fireEvent.click(within(np).getByRole('radio', { name: 'Частный дом' }));
    expect(ko().value).toBe('0,5');
    expect(np).toHaveTextContent('принято по практике');
    change(ko(), '0,6');
    fireEvent.click(within(np).getByRole('radio', { name: 'Квартира' }));
    expect(ko().value).toBe('0,6');
    fireEvent.click(within(np).getByRole('radio', { name: /^Вручную/ }));
    fireEvent.click(within(np).getByRole('button', { name: 'Создать проект' }));
    expect(stored().list.find(p => p.id === stored().cur)?.cfg.ko).toBe(0.6);
  });
});

describe('empty panel', () => {
  it('offers to add a group or build by rooms instead of empty gauges', async () => {
    wide(true);
    seed([]);
    window.location.hash = '#panel';
    render(<App />);
    const d = await screen.findByRole('dialog', { name: 'Щиток' });
    const add = await within(d).findByRole('button', { name: 'Добавить группу' });
    expect(d.querySelector('.pnl-board')).toBeNull();
    fireEvent.click(add);
    expect(stored().list[0].lines).toHaveLength(1);
    window.history.replaceState(null, '', window.location.pathname);
  });
});

describe('estimate without prices', () => {
  it('shows a total in one tap and says it is approximate', async () => {
    wide(true);
    seed([typical()]);
    window.location.hash = '#estimate';
    render(<App />);
    const d = await screen.findByRole('dialog', { name: 'Смета' });
    fireEvent.click(await within(d).findByRole('button', { name: 'Показать ориентировочные цены' }));
    await waitFor(() => expect(d.querySelector('.est-ks')).toHaveTextContent(/ориентировочно, декабрь 2026/));
    expect(within(d).queryByRole('button', { name: 'Показать ориентировочные цены' })).toBeNull();
    expect(d).toHaveTextContent('Метры кабеля в смете приблизительные');
    window.history.replaceState(null, '', window.location.pathname);
  });
});

describe('project file through the share menu', () => {
  const nav = (share: () => Promise<void>) => vi.stubGlobal('navigator', Object.create(navigator, { share: { value: share }, canShare: { value: () => true } }) as Navigator);

  it('sends a readable copy of the project', async () => {
    const share = vi.fn<(d: ShareData) => Promise<void>>(() => Promise.resolve());
    nav(share as unknown as () => Promise<void>);
    const p = sampleProject();
    expect(canShareProject(p)).toBe(true);
    await act(() => shareProjectFile(p));
    const file = share.mock.calls[0][0].files?.[0] as File;
    expect(file.name).toMatch(/^ampli-.+\.txt$/);
    expect(file.type).toBe('text/plain');
    expect(JSON.parse(await file.text())).toMatchObject({ app: 'ampli', id: p.id });
    expect(currentToast()?.text).toBe('Файл передан');
  });

  it('says nothing about success when the menu is closed', async () => {
    const before = currentToast();
    nav(() => Promise.reject(new DOMException('no', 'AbortError')));
    await act(() => shareProjectFile(sampleProject()));
    expect(currentToast()).toBe(before);
  });

  it('is not offered where the browser cannot share files', () => {
    expect(canShareProject(sampleProject())).toBe(false);
  });
});

describe('screen that stays on', () => {
  it('holds the lock while needed, takes it again after return and lets it go', async () => {
    const release = vi.fn(() => Promise.resolve());
    const locks: { released: boolean; release: () => Promise<void> }[] = [];
    const request = vi.fn(() => {
      const l = { released: false, release };
      locks.push(l);
      return Promise.resolve(l);
    });
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator) as Navigator, { wakeLock: { request } }));
    const { rerender } = renderHook(({ on }) => useWakeLock(on), { initialProps: { on: false } });
    expect(request).not.toHaveBeenCalled();
    rerender({ on: true });
    await waitFor(() => expect(locks).toHaveLength(1));
    await act(() => Promise.resolve());
    locks[0].released = true;
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    await act(() => Promise.resolve());
    rerender({ on: false });
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('does nothing where the browser has no such feature', () => {
    expect(() => renderHook(() => useWakeLock(true))).not.toThrow();
  });
});
