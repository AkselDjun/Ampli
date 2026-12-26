import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AskMessage } from '../../cloud/protocol';

const api = vi.hoisted(() => ({ pull: vi.fn(), push: vi.fn(), user: null as null | { uid: string; email?: string; displayName?: string; phoneNumber?: null; providerData?: object[]; emailVerified?: boolean; reload?: () => Promise<void>; getIdToken?: (fresh: boolean) => Promise<string>; getIdTokenResult: () => Promise<{ token: string; claims: { email_verified: boolean } }> } }));
vi.mock('../../cloud/rest', async load => ({ ...(await load<typeof import('../../cloud/rest')>()), pull: api.pull, push: api.push }));
vi.mock('firebase/auth', () => ({ signOut: async () => { api.user = null; } }));
vi.mock('../../account/session', () => ({ auth: () => ({ authStateReady: () => Promise.resolve(), get currentUser() { return api.user; } }) }));

import { serve } from '../../cloud/page';
import { openPort } from '../../cloud/port';
import { CloudError } from '../../cloud/rest';

const origin = window.location.origin;
const parent = { postMessage: vi.fn() };
const say = (data: { n: number; ask?: Partial<AskMessage['ask']> }, from: unknown = parent, by = origin) => window.dispatchEvent(new MessageEvent('message', { data, origin: by, source: from as Window }));

beforeEach(() => {
  api.pull.mockReset();
  api.push.mockReset();
  parent.postMessage.mockReset();
  api.user = { uid: 'u1', email: 'ivan@mail.by', displayName: 'Иван Иванов', phoneNumber: null, providerData: [{ providerId: 'google.com', displayName: 'Иван Иванов', phoneNumber: null }], getIdTokenResult: () => Promise.resolve({ token: 't', claims: { email_verified: true } }) };
});
afterEach(() => vi.useRealTimers());

it('answers only the application itself and only for the signed-in person', async () => {
  vi.stubGlobal('parent', parent);
  serve();
  say({ n: 0, ask: { do: 'who' } });
  await vi.waitFor(() => expect(parent.postMessage).toHaveBeenCalledWith({ ok: true, value: { id: 'u1', email: 'ivan@mail.by', name: 'Иванов Иван', phone: '' }, n: 0 }, origin));
  api.pull.mockResolvedValue({ docs: [], at: '' });
  say({ n: 1, ask: { do: 'pull', uid: 'u1', since: '' } }, parent, 'https://evil.example');
  say({ n: 2, ask: { do: 'pull', uid: 'u1', since: '' } }, {});
  say({ n: 3, ask: { do: 'pull', uid: 'u1', since: 'x' } });
  await vi.waitFor(() => expect(parent.postMessage).toHaveBeenCalledWith({ ok: true, value: { docs: [], at: '' }, n: 3 }, origin));
  expect(api.pull.mock.calls).toEqual([[{ uid: 'u1', token: 't', renew: expect.any(Function) }, 'x']]);
  const code = async (n: number, want: string) => vi.waitFor(() => expect(parent.postMessage).toHaveBeenCalledWith({ ok: false, code: want, n }, origin));
  say({ n: 4, ask: { do: 'pull', uid: 'u2', since: '' } });
  await code(4, 'signed-out');
  api.push.mockRejectedValueOnce(new CloudError('denied')).mockRejectedValueOnce(new Error('x'));
  say({ n: 5, ask: { do: 'push', uid: 'u1' } });
  await code(5, 'denied');
  say({ n: 6, ask: { do: 'push', uid: 'u1' } });
  await code(6, 'failed');
  api.user = { uid: 'u1', getIdTokenResult: () => Promise.reject(Object.assign(new Error('x'), { code: 'auth/network-request-failed' })) };
  say({ n: 7, ask: { do: 'push', uid: 'u1' } });
  await code(7, 'offline');
  api.user = { uid: 'u1', getIdTokenResult: () => Promise.reject(new Error('x')) };
  say({ n: 8, ask: { do: 'push', uid: 'u1' } });
  await code(8, 'signed-out');
  const old = { token: 'old', claims: { email_verified: false } };
  const u = { uid: 'u1', emailVerified: false, reload: vi.fn(() => Promise.resolve()), getIdToken: vi.fn(() => Promise.resolve('new')), getIdTokenResult: () => Promise.resolve(old) };
  api.user = u;
  say({ n: 9, ask: { do: 'pull', uid: 'u1', since: '' } });
  await code(9, 'unverified');
  u.reload.mockImplementation(async () => { u.emailVerified = true; });
  say({ n: 10, ask: { do: 'pull', uid: 'u1', since: 'y' } });
  await vi.waitFor(() => expect(api.pull).toHaveBeenLastCalledWith({ uid: 'u1', token: 'new', renew: expect.any(Function) }, 'y'));
  expect(u.getIdToken).toHaveBeenCalledWith(true);
  say({ n: 11, ask: { do: 'leave' } });
  await vi.waitFor(() => expect(parent.postMessage).toHaveBeenCalledWith({ ok: true, value: 'ok', n: 11 }, origin));
  say({ n: 12, ask: { do: 'who' } });
  await vi.waitFor(() => expect(parent.postMessage).toHaveBeenCalledWith({ ok: true, value: null, n: 12 }, origin));
  vi.unstubAllGlobals();
});

it('keeps the number of the answer apart from the number of the message', async () => {
  const port = openPort();
  const el = document.querySelector('iframe') as HTMLIFrameElement;
  const post = vi.fn();
  Object.defineProperty(el, 'contentWindow', { value: { postMessage: post } });
  el.dispatchEvent(new Event('load'));
  void port.ask({ do: 'look', id: 'a' });
  void port.ask({ do: 'reply', id: 'a', data: 'x', n: 7 });
  await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(2));
  expect(post.mock.calls[1][0]).toEqual({ n: 2, ask: { do: 'reply', id: 'a', data: 'x', n: 7 } });
  port.close();
});

it('talks to the hidden page and gives up when it is silent or closed', async () => {
  vi.useFakeTimers();
  const port = openPort();
  const el = document.querySelector('iframe') as HTMLIFrameElement;
  expect(el.src).toMatch(/\/sync\.html$/);
  const post = vi.fn();
  const win = { postMessage: post };
  Object.defineProperty(el, 'contentWindow', { value: win });
  el.dispatchEvent(new Event('load'));
  const one = port.ask({ do: 'pull', uid: 'u1', since: '' });
  await vi.advanceTimersByTimeAsync(0);
  expect(post).toHaveBeenCalledWith({ n: 1, ask: { do: 'pull', uid: 'u1', since: '' } }, origin);
  say({ n: 1, ok: true, value: 'no' } as never, {});
  say({ n: 1, ok: true, value: 'ok' } as never, win);
  await expect(one).resolves.toMatchObject({ value: 'ok' });
  const two = port.ask({ do: 'pull', uid: 'u1', since: '' });
  await vi.advanceTimersByTimeAsync(121_000);
  await expect(two).resolves.toEqual({ ok: false, code: 'offline' });
  const three = port.ask({ do: 'pull', uid: 'u1', since: '' });
  port.close();
  await expect(three).resolves.toEqual({ ok: false, code: 'offline' });
  expect(document.querySelector('iframe')).toBeNull();
});
