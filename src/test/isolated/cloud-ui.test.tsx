import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { freshCloud } from '../../core/cloudtypes';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import type { Project } from '../../core/types';

const port = vi.hoisted(() => ({ ask: vi.fn(), close: vi.fn() }));
vi.mock('../../cloud/port', () => ({ openPort: () => port }));
vi.mock('../../store/shelf', async load => ({ ...(await load<typeof import('../../store/shelf')>()), getShelf: async () => null, putShelf: async () => undefined, dropShelf: async () => undefined }));
vi.mock('../../ui/account', async load => ({ ...(await load<typeof import('../../ui/account')>()), ACCOUNT_ON: true }));

import { cloudView, readCloud, resetCloudView, saveCloud, setCloudView } from '../../store/cloudstate';
import { saveAccount } from '../../ui/account';
import { ACCOUNT_KEY, readAccount } from '../../ui/account';
import { useAccountDialog } from '../../ui/accountDialog';
import { CloudLine, cloudText } from '../../ui/CloudLine';
import { CloudSync, POLL_MS, PUSH_DELAY_MS, RETRY_MS } from '../../ui/CloudSync';

const ME = { id: 'u1', email: 'ivan@mail.by', name: 'Иванов Иван', phone: '' };
const make = (id: string): Project => ({ ...newProject(blank(), id), id, updated: 5, sample: false });
const locks = (free: boolean) => Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: async (_: string, __: object, f: (l: object | null) => Promise<void>) => f(free ? {} : null) } });
const pulls = () => port.ask.mock.calls.filter(([m]) => m.do === 'pull').length;
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  resetCloudView();
  saveCloud(freshCloud('u1'));
  port.close.mockReset();
  port.ask.mockReset().mockImplementation(async (m: { do: string }) => ({ ok: true, value: m.do === 'who' ? ME : m.do === 'pull' ? { docs: [], at: '' } : 'ok' }));
});
afterEach(() => {
  Reflect.deleteProperty(navigator, 'locks');
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('syncing while the application is open', () => {
  it('sends changes after a pause and looks for news from time to time', async () => {
    locks(true);
    const dispatch = vi.fn();
    const { rerender, unmount } = render(<CloudSync list={[make('a')]} dispatch={dispatch} stopped={false} />);
    await pass(0);
    expect(readCloud()?.base).toEqual({ a: 5 });
    expect(cloudView().phase).toBe('ok');
    rerender(<CloudSync list={[{ ...make('a'), updated: 6 }]} dispatch={dispatch} stopped={false} />);
    await pass(PUSH_DELAY_MS);
    expect(readCloud()?.base).toEqual({ a: 6 });
    const n = pulls();
    await pass(POLL_MS);
    expect(pulls()).toBe(n + 1);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await pass(0);
    expect(pulls()).toBe(n + 1);
    await pass(25_000);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await pass(0);
    expect(pulls()).toBe(n + 2);
    unmount();
    expect(port.close).toHaveBeenCalledOnce();
  });

  it('waits longer after each failure, edits do not break the pause, the network does', async () => {
    locks(true);
    const random = vi.spyOn(Math, 'random').mockReturnValue(1);
    const whos = () => port.ask.mock.calls.length;
    port.ask.mockResolvedValue({ ok: false, code: 'busy' });
    const dispatch = vi.fn();
    const view = (n: number) => <CloudSync list={[{ ...make('a'), updated: n }]} dispatch={dispatch} stopped={false} />;
    const { rerender } = render(view(5));
    await pass(0);
    expect(cloudView().phase).toBe('error');
    expect(whos()).toBe(1);
    rerender(view(6));
    await pass(PUSH_DELAY_MS);
    expect(whos()).toBe(1);
    await pass(RETRY_MS);
    expect(whos()).toBe(2);
    await pass(RETRY_MS);
    expect(whos()).toBe(2);
    await pass(RETRY_MS);
    expect(whos()).toBe(3);
    act(() => { window.dispatchEvent(new Event('online')); });
    await pass(0);
    expect(whos()).toBe(4);
    random.mockRestore();
  });

  it('asks the application to take a project from the account', async () => {
    const dispatch = vi.fn();
    port.ask.mockImplementation(async (m: { do: string }) => ({ ok: true, value: m.do === 'who' ? ME : { docs: [{ id: 'b', updated: 9, gone: false, data: JSON.stringify(make('b')) }], at: '' } }));
    render(<CloudSync list={[make('a')]} dispatch={dispatch} stopped={false} />);
    await pass(0);
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ t: 'sync', list: [expect.objectContaining({ id: 'a' }), expect.objectContaining({ id: 'b', updated: 9 })] }));
  });

  it('leaves the work to the tab that already does it and stops on a conflict', async () => {
    locks(false);
    const { rerender } = render(<CloudSync list={[make('a')]} dispatch={vi.fn()} stopped={false} />);
    await pass(0);
    expect(cloudView().phase).toBe('other-tab');
    rerender(<CloudSync list={[make('a')]} dispatch={vi.fn()} stopped />);
    expect(cloudView().phase).toBe('conflict');
    expect(port.ask).not.toHaveBeenCalled();
  });
});

const Mode = () => <output>{useAccountDialog() ?? 'нет'}</output>;

describe('the line about the account', () => {
  it('offers the account only when there is something to keep', () => {
    saveCloud(null);
    const { rerender, container } = render(<CloudLine offer={false} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<CloudLine offer />);
    render(<Mode />);
    fireEvent.click(screen.getByRole('button', { name: 'Создать аккаунт' }));
    expect(screen.getByText('up')).toBeVisible();
    act(() => saveAccount(ME));
    fireEvent.click(screen.getByRole('button', { name: 'Аккаунт' }));
    expect(screen.getByText('in')).toBeVisible();
    localStorage.setItem(ACCOUNT_KEY, 'old@mail.by');
    expect(readAccount()).toEqual({ email: 'old@mail.by', name: '', phone: '' });
  });

  it('says what happens with the projects', () => {
    act(() => saveAccount(ME));
    render(<CloudLine offer />);
    act(() => setCloudView({ phase: 'signed-out' }));
    expect(screen.getByText(/Вы не вошли в аккаунт/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Войти' })).toBeVisible();
    act(() => setCloudView({ phase: 'unverified' }));
    expect(screen.getByText(/Подтвердите почту/)).toBeVisible();
    expect(cloudText({ phase: 'ok', at: new Date(2026, 11, 22, 9, 5).getTime(), big: ['Дом'], held: 2 })).toBe('Проекты сохранены в аккаунт в 09:05. Слишком большие и остались только здесь: «Дом». 2 проекта сохранены в новой версии Ampli. Обновите страницу, чтобы открыть');
  });
});
