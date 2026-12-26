import { act, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';

const port = vi.hoisted(() => ({ ask: vi.fn(), close: vi.fn() }));
vi.mock('../../cloud/port', () => ({ openPort: () => port }));
vi.mock('../../cloud/teamsync', () => ({ syncTeam: async () => undefined }));
vi.mock('../../store/shelf', async load => ({ ...(await load<typeof import('../../store/shelf')>()), getShelf: async () => null, putShelf: async () => undefined, dropShelf: async () => undefined }));

import { freshCloud } from '../../core/cloudtypes';
import { cloudView, readCloud, saveCloud } from '../../store/cloudstate';
import { CloudSync, POLL_MS } from '../../ui/CloudSync';

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
let busy = true;

afterEach(() => {
  Reflect.deleteProperty(navigator, 'locks');
  vi.useRealTimers();
});

it('когда первое окно закрыли, второе рядом само продолжает сохранять проекты в аккаунт', async () => {
  vi.useFakeTimers();
  Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: async (_: string, __: object, f: (l: object | null) => Promise<void>) => f(busy ? null : {}) } });
  port.ask.mockImplementation(async (m: { do: string }) => ({ ok: true, value: m.do === 'who' ? { id: 'u1', email: 'ivan@mail.by', name: '', phone: '' } : m.do === 'pull' ? { docs: [], at: '' } : m.do === 'links' || m.do === 'mine' ? [] : 'ok' }));
  saveCloud(freshCloud('u1'));
  const p = { ...newProject(blank(), 'Дом'), id: 'a', updated: 5, sample: false };
  const dispatch = vi.fn();
  const { rerender } = render(<CloudSync list={[p]} dispatch={dispatch} stopped={false} />);
  await pass(0);
  expect(cloudView().phase).toBe('other-tab');
  busy = false;
  act(() => { window.dispatchEvent(new Event('focus')); });
  rerender(<CloudSync list={[{ ...p, updated: 6 }]} dispatch={dispatch} stopped={false} />);
  await pass(2 * POLL_MS);
  expect(readCloud()?.base).toEqual({ a: 6 });
});
