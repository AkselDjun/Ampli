import { useReducer } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { freshCloud } from '../../core/cloudtypes';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import type { Project } from '../../core/types';

const port = vi.hoisted(() => ({ ask: vi.fn(), close: vi.fn() }));
const team = vi.hoisted(() => ({ sync: vi.fn() }));
vi.mock('../../cloud/port', () => ({ openPort: () => port }));
vi.mock('../../cloud/teamsync', () => ({ syncTeam: team.sync }));
vi.mock('../../store/shelf', async load => ({ ...(await load<typeof import('../../store/shelf')>()), getShelf: async () => null, putShelf: async () => undefined, dropShelf: async () => undefined }));
vi.mock('../../ui/account', async load => ({ ...(await load<typeof import('../../ui/account')>()), ACCOUNT_ON: true }));

import { cloudView, readCloud, resetCloudView, saveCloud, setCloudView } from '../../store/cloudstate';
import { clearConsent, hasConsent, saveAccount } from '../../ui/account';
import { ACCOUNT_KEY, readAccount } from '../../ui/account';
import { useAccountDialog } from '../../ui/accountDialog';
import { CloudLine, cloudText } from '../../ui/CloudLine';
import { ImagesInCloud, LibConsent } from '../../ui/CloudLib';
import { LibContext } from '../../store/LibContext';
import { emptyLib, libReducer } from '../../store/lib';
import type { Lib } from '../../store/lib';
import type { TeamIo } from '../../cloud/teamsync';
import { freshLibCloud, readLibCloud, saveLibCloud } from '../../store/libcloud';
import { EDITS_WAIT_MS } from '../../core/netwait';
import { saveNetWait } from '../../store/netwait';
import { currentToast, dismissToast } from '../../ui/toast';
import { Toaster } from '../../ui/common';
import { CloudSync, ANSWER_MS, POLL_MS, PUSH_DELAY_MS, RETRY_MS } from '../../ui/CloudSync';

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
  team.sync.mockReset().mockResolvedValue(undefined);
  port.ask.mockReset().mockImplementation(async (m: { do: string }) => ({ ok: true, value: m.do === 'who' ? ME : m.do === 'pull' ? { docs: [], at: '' } : m.do === 'links' ? [] : 'ok' }));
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

  it('reminds to go online once a day when edits have waited for more than a day', async () => {
    locks(true);
    saveNetWait({ ok: Date.now() - 2 * EDITS_WAIT_MS, told: 0 });
    port.ask.mockImplementation(async () => ({ ok: false, code: 'offline' }));
    render(<CloudSync list={[make('a')]} dispatch={vi.fn()} stopped={false} />);
    await pass(0);
    expect(currentToast()?.text).toContain('правки в 1 проекте есть только на этом устройстве');
    dismissToast();
    await pass(POLL_MS);
    expect(currentToast()).toBeNull();
  });

  it('tells once that a shop has answered and opens the requests of that project', async () => {
    locks(true);
    const live = { id: 'a'.repeat(22), key: 'b'.repeat(22) };
    const ask = { ...live, shop: 'Мир света', note: '', at: 1, till: 2, mark: '' };
    const link = { id: live.id, at: 1, till: 2, seen: 1, reply: 'x', n: 1 };
    port.ask.mockImplementation(async (m: { do: string }) => ({ ok: true, value: m.do === 'who' ? ME : m.do === 'pull' ? { docs: [], at: '' } : m.do === 'links' ? [link] : 'ok' }));
    const onAsks = vi.fn();
    render(<><CloudSync list={[{ ...make('a'), asks: [ask] }]} dispatch={vi.fn()} stopped={false} onAsks={onAsks} /><Toaster /></>);
    await pass(0);
    await pass(1000);
    expect(screen.getByText('«Мир света» прислал цены для проекта «a»')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Сравнить цены' }));
    expect(onAsks).toHaveBeenCalledExactlyOnceWith('a');
    await pass(POLL_MS + 1000);
    expect(screen.queryByText('«Мир света» прислал цены для проекта «a»')).toBeNull();
  });

  it('tells within a minute that the customer has answered', async () => {
    locks(true);
    const live = { id: 'a'.repeat(22), key: 'b'.repeat(22), at: 1, till: Date.now() + 86400_000, mark: '' };
    let n = 0;
    port.ask.mockImplementation(async (m: { do: string }) => ({ ok: true, value: m.do === 'who' ? ME : m.do === 'pull' ? { docs: [], at: '' } : m.do === 'links' ? [{ id: live.id, at: 1, till: live.till, seen: 1, reply: 'x', n }] : 'ok' }));
    render(<><CloudSync list={[{ ...make('a'), live }]} dispatch={vi.fn()} stopped={false} /><Toaster /></>);
    await pass(0);
    await pass(PUSH_DELAY_MS + 1000);
    expect(screen.queryByText('Заказчик ответил по смете «a»')).toBeNull();
    n = 1;
    await pass(ANSWER_MS);
    await pass(1000);
    expect(screen.getByText('Заказчик ответил по смете «a»')).toBeInTheDocument();
  });

  it('tells about the marks of a mate, opens the object and keeps the projects in sync when the crew fails', async () => {
    locks(true);
    team.sync.mockImplementationOnce(async (_: string, io: TeamIo) => {
      io.tell({ k: 'marks', id: 'a', project: 'Дом', who: 'Пётр', n: 2 });
      throw new Error('offline');
    });
    const onTeam = vi.fn();
    render(<><CloudSync list={[make('a')]} dispatch={vi.fn()} stopped={false} onTeam={onTeam} /><Toaster /></>);
    await pass(0);
    await pass(1000);
    expect(cloudView().phase).toBe('ok');
    expect(screen.getByText('Пётр: 2 новые отметки по объекту «Дом»')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Открыть' }));
    expect(onTeam).toHaveBeenCalledExactlyOnceWith({ id: 'a' });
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

const start: Lib = { ...emptyLib(), prices: { Кабель: 5 } };

function WithLib() {
  const [lib, dispatch] = useReducer(libReducer, start);
  return (
    <LibContext.Provider value={{ lib, dispatch }}>
      <CloudSync list={[make('a')]} dispatch={vi.fn()} stopped={false} />
      <LibConsent />
      <ImagesInCloud />
      <output data-testid="prices">{JSON.stringify(lib.prices)}</output>
      <button type="button" onClick={() => dispatch({ t: 'price', name: 'Автомат', value: '7' })}>Цена</button>
    </LibContext.Provider>
  );
}

describe('«Мои данные» в аккаунте', () => {
  const kept = () => port.ask.mock.calls.filter(([m]) => m.do === 'keep').map(([m]) => m.item);

  beforeEach(() => {
    locks(true);
    saveLibCloud(null);
    clearConsent();
    saveAccount(ME);
    port.ask.mockImplementation(async (m: { do: string }) => ({ ok: true, value: m.do === 'who' ? ME : m.do === 'pull' ? { docs: [], at: '' } : m.do === 'mine' || m.do === 'links' ? [] : 'ok' }));
  });

  it('уходят только после согласия, а подпись и печать по отдельной отметке', async () => {
    render(<WithLib />);
    await pass(0);
    expect(cloudView().lib).toBe('ask');
    expect(kept()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Согласиться и сохранять' }));
    await pass(0);
    expect(hasConsent()).toBe(true);
    expect(kept().map(i => i.id)).toEqual(['lib']);
    expect(cloudView().lib).toBe('ok');
    fireEvent.click(screen.getByRole('button', { name: 'Цена' }));
    await pass(PUSH_DELAY_MS);
    expect(kept().slice(-1)[0].data).toContain('Автомат');
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    fireEvent.click(screen.getByRole('checkbox'));
    await pass(0);
    expect(screen.getByRole('checkbox')).toBeChecked();
    expect(kept().slice(-1)[0].id).toBe('img');
    expect(readLibCloud()?.img).toBe(true);
  });

  it('приходят из аккаунта и дополняют данные устройства', async () => {
    port.ask.mockImplementation(async (m: { do: string }) => ({ ok: true, value: m.do === 'who' ? ME : m.do === 'pull' ? { docs: [], at: '' } : m.do === 'mine' ? [{ id: 'lib', updated: 5, gone: false, schema: 1, data: JSON.stringify({ prices: { Щит: 40 } }) }] : m.do === 'links' ? [] : 'ok' }));
    saveLibCloud(freshLibCloud('u1'));
    render(<WithLib />);
    await pass(0);
    expect(JSON.parse(screen.getByTestId('prices').textContent)).toEqual({ Щит: 40, Кабель: 5 });
    expect(kept()).toHaveLength(1);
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
    expect(cloudText({ phase: 'ok', at: new Date(2026, 11, 22, 9, 5).getTime(), big: ['Дом'], held: 2, lib: 'ok', img: false, team: 'ok' })).toBe('Проекты сохранены в аккаунт в 09:05. Слишком большие и остались только здесь: «Дом». 2 проекта сохранены в новой версии Ampli. Обновите страницу, чтобы открыть');
  });
});
