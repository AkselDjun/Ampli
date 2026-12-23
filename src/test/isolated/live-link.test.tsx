import { useEffect, useReducer, useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CloudAsk, CloudReply } from '../../cloud/protocol';
import { CloudError } from '../../cloud/rest';
import { closeLink, links, look, markSeen, publish, sendReply, setGate, tryCode } from '../../cloud/liverest';
import { wipe } from '../../cloud/rest';
import { fakeFirestore, fetchFrom } from '../firestore';
import type { Project } from '../../core/types';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import type { LiveAddress } from '../../core/links';
import { packApproval, readLiveHash } from '../../core/links';
import { newLive, openReplies, sealLive, sealReplies } from '../../core/live';
import { packEstimate } from '../../core/share';
import { codeProof } from '../../core/signcode';
import { emptyLib, libReducer } from '../../store/lib';
import { LibContext } from '../../store/LibContext';
import { init, reducer } from '../../store/reducer';
import { freshCloud } from '../../core/cloudtypes';
import { saveCloud, setCloudHand } from '../../store/cloudstate';
import { LIVE_CLOSE_KEY, readClosing, setLiveLinks } from '../../store/livelinks';

const me = { uid: 'u1', token: 'u1' };
const net = vi.hoisted(() => ({ down: false, code: 'offline', deaf: false, blind: false }));

const serve = async (m: CloudAsk): Promise<CloudReply> => {
  if (net.down) return { ok: false, code: net.code as 'offline' };
  try {
    switch (m.do) {
      case 'who': return { ok: true, value: { id: 'u1', email: 'a@b.by', name: '', phone: '' } };
      case 'look': return { ok: true, value: await look(m.id) };
      case 'seen': return { ok: true, value: await markSeen(m.id) };
      case 'reply': {
        const value = await sendReply(m.id, m.data, m.n, m.signed);
        return net.deaf ? { ok: false, code: 'offline' } : { ok: true, value };
      }
      case 'try': return { ok: true, value: await tryCode(m.item) };
      case 'gate': return { ok: true, value: await setGate(me, m.id, m.proof) };
      case 'links': return net.blind ? { ok: false, code: 'offline' } : { ok: true, value: await links(me) };
      case 'publish': return { ok: true, value: await publish(me, m.item) };
      case 'close': return { ok: true, value: await closeLink(me, m.id) };
      default: return { ok: false, code: 'failed' };
    }
  } catch (e) {
    return { ok: false, code: e instanceof CloudError ? e.code : 'failed' };
  }
};
vi.mock('../../cloud/port', () => ({ openPort: () => ({ ask: (m: CloudAsk) => serve(m), close: () => undefined }) }));
vi.mock('../../ui/account', async load => ({ ...(await load<typeof import('../../ui/account')>()), ACCOUNT_ON: true }));

import { estimateShareOf } from '../../ui/estimateShare';
import { LOOK_MS, LiveLink } from '../../ui/LiveLink';
import { LiveView } from '../../ui/LiveView';
import { NudgeSheet } from '../../ui/NudgeSheet';
import { Toaster } from '../../ui/common';
import { closeLive, closeWithProject, syncLinks } from '../../cloud/live';
import { parseLocation } from '../../app/location';

let db = fakeFirestore();
const onReply = vi.fn();
const shown: { p: Project | null } = { p: null };
const mine = (): Project => shown.p as Project;

function Master({ start }: { start: Project }) {
  const [state, dispatch] = useReducer(reducer, { list: [start], cur: start.id }, init);
  const [lib, libDispatch] = useReducer(libReducer, emptyLib());
  const [n, setN] = useState(0);
  const p = state.list[0];
  useEffect(() => { shown.p = p; }, [p]);
  return (
    <LibContext.Provider value={{ lib, dispatch: libDispatch }}>
      <LiveLink key={n} p={p} dispatch={dispatch} onReply={onReply} />
      <button onClick={() => dispatch({ t: 'meta', field: 'address', value: 'Минск, Мира 5' })}>правка</button>
      <button onClick={() => dispatch({ t: 'liveGot', id: p.id, n: 1 })}>прочитано</button>
      <button onClick={() => setN(n + 1)}>заново</button>
      <Toaster />
    </LibContext.Provider>
  );
}

const flat = (): Project => ({ ...newProject({ ...sample(), sample: false }, 'Квартира Петровых'), stage: 1, sent: { at: Date.now() - 5 * 86400_000, lines: {}, total: 100 } } as Project);
const press = async (name: string | RegExp) => {
  const button = await screen.findByRole('button', { name });
  await act(async () => { fireEvent.click(button); });
};
const address = () => {
  const a = readLiveHash(new URL(screen.getByLabelText<HTMLInputElement>('Адрес короткой ссылки').value).hash);
  if (!a) throw new Error('no address');
  return a;
};
const code = (): string => mine().signCode ?? '';
const wrong = (): string => (code() === '111111' ? '222222' : '111111');
const enter = async (value: string) => {
  fireEvent.change(await screen.findByLabelText('Код от мастера'), { target: { value } });
  await press('Согласовать');
};
const fault = (): string => document.querySelector('.sheet .f-err')?.textContent ?? '';
const answer = async (live: LiveAddress, texts: string[], n = 1) => {
  const reply = await sealReplies(live, texts);
  const page = await look(live.id);
  await tryCode({ id: live.id, n: 1, turn: newLive().id, proof: await codeProof(live, code()), reply, stamp: page?.stamp ?? '' });
  await sendReply(live.id, reply, n, true);
};
const plain = async () => {
  const p = flat();
  const live = { ...newLive(), at: 1, till: Date.now() + 86400_000, mark: 'm' };
  await publish(me, { id: live.id, data: await sealLive(live, 'estimate', packEstimate(estimateShareOf(p, emptyLib(), 1))), till: live.till, n: 0 });
  return { live, p: { ...p, live } };
};
const create = async () => {
  const view = render(<Master start={flat()} />);
  await press('Создать короткую ссылку');
  await screen.findByText('Ещё не открывали');
  return { view, live: address() };
};

beforeEach(() => {
  db = fakeFirestore();
  net.down = false;
  net.deaf = false;
  net.blind = false;
  net.code = 'offline';
  onReply.mockReset();
  vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'demo.firebaseapp.com');
  vi.stubGlobal('fetch', fetchFrom(db));
  saveCloud(freshCloud('u1'));
  setCloudHand(null);
  setLiveLinks(null);
  localStorage.removeItem(LIVE_CLOSE_KEY);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('короткая ссылка у мастера', () => {
  it('на сервере нет ни адреса, ни названия, ни ключа', async () => {
    const { live } = await create();
    const stored = JSON.stringify([...db.docs.values()]);
    expect(stored).toContain(live.id);
    for (const secret of [live.key, code(), 'Петровых', 'Квартира']) expect(stored).not.toContain(secret);
    expect(parseLocation('#v=' + live.id + '.' + live.key).link?.kind).toBe('live');
  });

  it('после правки обновляет смету по тому же адресу', async () => {
    const { live } = await create();
    expect(screen.queryByRole('button', { name: 'Обновить смету по ссылке' })).toBeNull();
    fireEvent.click(screen.getByText('правка'));
    await press('Обновить смету по ссылке');
    await screen.findAllByText('Заказчик увидит новую смету по той же ссылке');
    expect(address()).toEqual(live);
    render(<LiveView live={live} own onClose={() => undefined} />);
    expect(await screen.findByText(/Минск, Мира 5/)).toBeTruthy();
  });

  it('видит, что заказчик открыл смету и согласовал её', async () => {
    const { live } = await create();
    await markSeen(live.id);
    await press('заново');
    expect(await screen.findByText(/^Просмотрено/)).toBeTruthy();
    const text = packApproval({ ref: mine().id, name: mine().name, tier: 'base', drop: [], total: 100, at: Date.now() });
    await answer(live, [text]);
    await press('заново');
    expect(await screen.findByText(/^Согласовано/)).toBeTruthy();
    await press('Посмотреть ответ заказчика');
    expect(onReply).toHaveBeenCalledWith(mine().id, 1, text, true);
    fireEvent.click(screen.getByText('правка'));
    expect(screen.queryByRole('button', { name: 'Обновить смету по ссылке' })).toBeNull();
    fireEvent.click(screen.getByText('прочитано'));
    await press('Обновить смету по ссылке');
    await waitFor(async () => expect((await look(live.id))?.n).toBe(0));
    expect(mine().live?.got).toBeUndefined();
  });

  it('ответ появляется у мастера сам, пока открыта смета', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { live } = await create();
      await answer(live, [packApproval({ ref: mine().id, name: 'Дом', tier: 'base', drop: [], total: 1, at: Date.now() })]);
      expect(screen.queryByRole('button', { name: 'Посмотреть ответ заказчика' })).toBeNull();
      await act(async () => { await vi.advanceTimersByTimeAsync(LOOK_MS + 500); });
      expect(await screen.findByRole('button', { name: 'Посмотреть ответ заказчика' })).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('не затирает ответ, о котором мастер ещё не знает', async () => {
    const { live } = await create();
    await answer(live, ['x']);
    fireEvent.click(screen.getByText('правка'));
    await press('Обновить смету по ссылке');
    expect(await screen.findByText(/Сначала посмотрите ответ/)).toBeTruthy();
    expect((await look(live.id))?.n).toBe(1);
  });

  it('просит согласовать ещё раз, если ответ прочитан, а смета не менялась', async () => {
    const { live } = await create();
    await answer(live, ['x']);
    await press('заново');
    await screen.findByRole('button', { name: 'Посмотреть ответ заказчика' });
    expect(screen.queryByRole('button', { name: 'Запросить согласование ещё раз' })).toBeNull();
    fireEvent.click(screen.getByText('прочитано'));
    await press('Запросить согласование ещё раз');
    await screen.findAllByText('Заказчик сможет согласовать смету ещё раз по той же ссылке');
    expect((await look(live.id))?.n).toBe(0);
    render(<LiveView live={live} own={false} onClose={() => undefined} />);
    await press('Согласовать смету');
    await enter(code());
    expect(await screen.findByText(/Вы согласовали смету/)).toBeTruthy();
  });

  it('показывает новый код, даже если связь пропала сразу после его замены', async () => {
    const { live } = await create();
    const old = code();
    net.blind = true;
    await press('Создать новый код');
    await waitFor(() => expect(code()).not.toBe(old));
    render(<LiveView live={live} own={false} onClose={() => undefined} />);
    await press('Согласовать смету');
    await enter(code());
    expect(await screen.findByText(/Вы согласовали смету/)).toBeTruthy();
  });

  it('закрывает доступ вторым нажатием', async () => {
    const { live } = await create();
    await press('Закрыть доступ');
    expect(await look(live.id)).not.toBeNull();
    await press('Закрыть доступ навсегда');
    await screen.findByRole('button', { name: 'Создать короткую ссылку' });
    expect(await look(live.id)).toBeNull();
    expect(mine().live).toBeUndefined();
  });

  it('объясняет, почему ссылка не создана', async () => {
    net.down = true;
    render(<Master start={flat()} />);
    await press('Создать короткую ссылку');
    expect(await screen.findByText(/Проверьте интернет и нажмите ещё раз/)).toBeTruthy();
    net.code = 'unverified';
    await press('Создать короткую ссылку');
    expect(await screen.findByText(/Подтвердите почту/)).toBeTruthy();
    expect(mine().live).toBeUndefined();
  });

  it('ссылка, закрытая на другом устройстве, убирается', async () => {
    const { live } = await create();
    await closeLink(me, live.id);
    await press('заново');
    await press('Убрать закрытую ссылку');
    expect(await screen.findByRole('button', { name: 'Создать короткую ссылку' })).toBeTruthy();
  });

  it('ссылка удалённого проекта закрывается, даже если связи не было', async () => {
    const { live } = await create();
    net.down = true;
    closeWithProject(mine());
    await act(async () => { await Promise.resolve(); });
    expect(readClosing()).toEqual([{ uid: 'u1', id: live.id }]);
    net.down = false;
    await act(async () => { await syncLinks(serve, 'u2'); });
    expect(readClosing()).toHaveLength(1);
    await act(async () => { await syncLinks(serve, 'u1'); });
    expect(readClosing()).toEqual([]);
    expect(await look(live.id)).toBeNull();
    expect(await closeLive(live.id)).toBe('');
  });

  it('удаление аккаунта закрывает его ссылки', async () => {
    const { live } = await create();
    await wipe(me);
    expect(await look(live.id)).toBeNull();
  });

  it('напоминание заказчику несёт короткую ссылку', async () => {
    await create();
    render(<NudgeSheet p={mine()} dispatch={() => undefined} onClose={() => undefined} />);
    expect(screen.getByLabelText<HTMLTextAreaElement>('Текст сообщения').value).toContain('#v=' + mine().live?.id);
  });
});

describe('короткая ссылка у заказчика', () => {
  it('отмечает просмотр один раз и отправляет согласование мастеру', async () => {
    const { live, view } = await create();
    view.unmount();
    const { unmount } = render(<LiveView live={live} own={false} onClose={() => undefined} />);
    await press('Согласовать смету');
    await enter(code());
    expect(await screen.findByText(/Вы согласовали смету/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Согласовать смету' })).toBeNull();
    const page = await look(live.id);
    expect(page?.seen).toBeGreaterThan(0);
    expect(page?.n).toBe(1);
    expect(await openReplies(live, page?.reply ?? '')).toHaveLength(1);
    unmount();
    render(<LiveView live={live} own={false} onClose={() => undefined} />);
    expect(await screen.findByText(/Вы согласовали смету/)).toBeTruthy();
  });

  it('мастер, открывший свою ссылку, просмотром не считается', async () => {
    const { live } = await create();
    render(<LiveView live={live} own onClose={() => undefined} />);
    await screen.findByRole('button', { name: 'Согласовать смету' });
    expect((await look(live.id))?.seen).toBeNull();
  });

  it('при обрыве связи согласование можно отправить ещё раз', async () => {
    const { live, view } = await create();
    view.unmount();
    render(<LiveView live={live} own={false} onClose={() => undefined} />);
    await screen.findByRole('button', { name: 'Согласовать смету' });
    net.down = true;
    await press('Согласовать смету');
    await enter(code());
    expect(await screen.findByText(/Согласование не отправлено/)).toBeTruthy();
    net.down = false;
    await press('Согласовать');
    expect(await screen.findByText(/Вы согласовали смету/)).toBeTruthy();
  });

  it('если ответ дошёл, а подтверждение потерялось, повтор не отправляет его второй раз', async () => {
    const { live } = await create();
    render(<LiveView live={live} own={false} onClose={() => undefined} />);
    await press('Согласовать смету');
    net.deaf = true;
    await enter(code());
    expect(await screen.findByText(/Согласование не отправлено/)).toBeTruthy();
    net.deaf = false;
    await press('Согласовать');
    expect(await screen.findByText(/Вы согласовали смету/)).toBeTruthy();
    expect((await look(live.id))?.n).toBe(1);
  });

  it('закрытая ссылка, чужой ключ и пропавшая связь объясняются словами', async () => {
    const { live, view } = await create();
    view.unmount();
    const a = render(<LiveView live={{ ...live, key: 'A'.repeat(22) }} own={false} onClose={() => undefined} />);
    expect(await screen.findByText('Ссылка неполная')).toBeTruthy();
    a.unmount();
    net.down = true;
    const b = render(<LiveView live={live} own={false} onClose={() => undefined} />);
    expect(await screen.findByText('Не удалось загрузить смету')).toBeTruthy();
    net.down = false;
    await press('Загрузить ещё раз');
    expect(await screen.findByRole('button', { name: 'Согласовать смету' })).toBeTruthy();
    b.unmount();
    await closeLink(me, live.id);
    render(<LiveView live={live} own={false} onClose={() => undefined} />);
    expect(await screen.findByText('Смета недоступна')).toBeTruthy();
  });

  it('без верного кода согласовать нельзя, а после пяти ошибок поможет только новый код', async () => {
    const { live } = await create();
    render(<LiveView live={live} own={false} onClose={() => undefined} />);
    await press('Согласовать смету');
    await enter('12');
    await waitFor(() => expect(fault()).toBe('Введите 6 цифр кода'));
    expect((await look(live.id))?.tries).toBe(0);
    for (const left of ['Осталось 4 попытки', 'Осталось 3 попытки', 'Осталось 2 попытки', 'Осталась 1 попытка']) {
      await enter(wrong());
      await waitFor(() => expect(fault()).toContain(left));
    }
    await enter(wrong());
    await waitFor(() => expect(fault()).toContain('Попросите у мастера новый код'));
    const old = code();
    await enter(old);
    await waitFor(() => expect(fault()).toContain('новый код'));
    expect((await look(live.id))?.n).toBe(0);
    await press('заново');
    expect(await screen.findByText(/согласование остановлено/)).toBeTruthy();
    await press('Создать новый код');
    await waitFor(() => expect(code()).not.toBe(old));
    await enter(old);
    await waitFor(() => expect(fault()).toContain('Осталось 4 попытки'));
    await enter(code());
    expect(await screen.findByText(/Вы согласовали смету/)).toBeTruthy();
    expect((await look(live.id))?.tries).toBe(0);
  });

  it('ответ в обход страницы без кода сервер не принимает', async () => {
    const { live } = await create();
    const reply = await sealReplies(live, ['подделка']);
    await expect(sendReply(live.id, reply, 1)).rejects.toThrow();
    await expect(sendReply(live.id, reply, 1, true)).rejects.toThrow();
    expect((await look(live.id))?.n).toBe(0);
  });

  it('смету, которую мастер обновил, пока страница была открыта, вслепую не согласовать', async () => {
    const { live } = await create();
    render(<LiveView live={live} own={false} onClose={() => undefined} />);
    await press('Согласовать смету');
    fireEvent.click(screen.getByText('правка'));
    await press('Обновить смету по ссылке');
    await screen.findAllByText('Заказчик увидит новую смету по той же ссылке');
    await enter(code());
    expect((await screen.findAllByText(/Мастер обновил смету/)).length).toBeGreaterThan(0);
    expect(await screen.findByText(/Минск, Мира 5/)).toBeTruthy();
    expect((await look(live.id))?.n).toBe(0);
  });

  it('старая ссылка согласуется без кода, пока мастер его не включит, и прежний ответ остаётся неподтверждённым', async () => {
    const { live, p } = await plain();
    render(<Master start={p} />);
    render(<LiveView live={live} own={false} onClose={() => undefined} />);
    await press('Согласовать смету');
    expect(await screen.findByText(/Вы согласовали смету/)).toBeTruthy();
    await press('заново');
    await press('Посмотреть ответ заказчика');
    expect(onReply.mock.lastCall?.[3]).toBe(false);
    await press('Включить код');
    await waitFor(() => expect(code()).toMatch(/^\d{6}$/));
    await press('заново');
    await press('Посмотреть ответ заказчика');
    expect(onReply.mock.lastCall?.[3]).toBe(false);
    await expect(sendReply(live.id, 'x', 2)).rejects.toThrow();
  });
});
