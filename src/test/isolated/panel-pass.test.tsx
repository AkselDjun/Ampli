import { useEffect, useReducer } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CloudAsk, CloudReply } from '../../cloud/protocol';
import { CloudError, wipe } from '../../cloud/rest';
import { closePass as closeDoc, keepPass, lookPass } from '../../cloud/passrest';
import { fakeFirestore, fetchFrom } from '../firestore';
import type { Project } from '../../core/types';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { emptyProfile } from '../../core/profile';
import { readPassHash } from '../../core/links';
import { packPass, passPage } from '../../core/panelpass';
import { sealLive } from '../../core/live';
import { emptyLib, libReducer } from '../../store/lib';
import { LibContext } from '../../store/LibContext';
import { init, reducer } from '../../store/reducer';
import { freshCloud } from '../../core/cloudtypes';
import { saveCloud, setCloudHand } from '../../store/cloudstate';
import { LIVE_CLOSE_KEY, readClosing } from '../../store/livelinks';
import { PASS_CACHE_KEY, keptPass } from '../../store/passcache';

const me = { uid: 'u1', token: 'u1' };
const net = vi.hoisted(() => ({ down: false, noClose: false }));

const serve = async (m: CloudAsk): Promise<CloudReply> => {
  if (net.down || (net.noClose && m.do === 'closePass')) return { ok: false, code: 'offline' };
  try {
    switch (m.do) {
      case 'who': return { ok: true, value: { id: 'u1', email: 'a@b.by', name: '', phone: '' } };
      case 'pass': return { ok: true, value: await lookPass(m.id) };
      case 'keepPass': return { ok: true, value: await keepPass(me, m.item) };
      case 'closePass': return { ok: true, value: await closeDoc(me, m.id) };
      case 'links': return { ok: true, value: [] };
      default: return { ok: false, code: 'failed' };
    }
  } catch (e) {
    return { ok: false, code: e instanceof CloudError ? e.code : 'failed' };
  }
};
vi.mock('../../cloud/port', () => ({ openPort: () => ({ ask: (m: CloudAsk) => serve(m), close: () => undefined }) }));
vi.mock('../../ui/account', async load => ({ ...(await load<typeof import('../../ui/account')>()), ACCOUNT_ON: true }));

import { PassBox } from '../../ui/PassBox';
import { PassView } from '../../ui/PassView';
import { LogBox } from '../../ui/LogBox';
import { WorkSheet } from '../../ui/WorkSheet';
import { PrintDoc } from '../../ui/PrintDoc';
import { qrShape } from '../../core/qr';
import { Toaster } from '../../ui/common';
import { closeWithProject, syncLinks } from '../../cloud/live';
import { parseLocation } from '../../app/location';

let db = fakeFirestore();
const shown: { p: Project | null } = { p: null };
const mine = (): Project => shown.p as Project;
const sticker = vi.fn();
const lib = { ...emptyLib(), brand: { ...emptyProfile(), kind: 'ip' as const, name: 'Петров Пётр Петрович', phone: '+375 29 123-45-67', email: 'p@example.by' } };

function Master({ start, brand = lib }: { start: Project; brand?: typeof lib }) {
  const [state, dispatch] = useReducer(reducer, { list: [start], cur: start.id }, init);
  const [book, libDispatch] = useReducer(libReducer, brand);
  const p = state.list[0];
  const a = calcAll(p.lines, p.cfg);
  useEffect(() => { shown.p = p; }, [p]);
  return (
    <LibContext.Provider value={{ lib: book, dispatch: libDispatch }}>
      <PassBox p={p} a={a} dispatch={dispatch} onSticker={sticker} onBrand={() => undefined} />
      <LogBox p={p} a={a} dispatch={dispatch} />
      <Toaster />
    </LibContext.Provider>
  );
}

const flat = (): Project => ({ ...newProject({ ...sample(), sample: false }, 'Квартира Петровых'), address: 'Минск, Мира 5', client: 'Семёнова Анна' });
const press = async (name: string | RegExp) => {
  const button = await screen.findByRole('button', { name });
  await act(async () => { fireEvent.click(button); });
};
const address = () => {
  const x = readPassHash(new URL(screen.getByLabelText<HTMLInputElement>('Адрес паспорта').value).hash);
  if (!x) throw new Error('no address');
  return x;
};
const create = async () => {
  const view = render(<Master start={flat()} />);
  await press('Создать паспорт с постоянным адресом');
  await screen.findByText(/^Обновлён/);
  return { view, pass: address() };
};
const write = async (text: string) => {
  fireEvent.change(screen.getByLabelText('Что сделано'), { target: { value: text } });
  await press('Добавить запись');
};
const open = (pass: { id: string; key: string }, own = false, onClose = vi.fn()) => ({ onClose, ...render(<PassView pass={pass} own={own} onClose={onClose} />) });

beforeEach(() => {
  db = fakeFirestore();
  net.down = false;
  net.noClose = false;
  sticker.mockReset();
  vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'demo.firebaseapp.com');
  vi.stubGlobal('fetch', fetchFrom(db));
  saveCloud(freshCloud('u1'));
  setCloudHand(null);
  localStorage.removeItem(LIVE_CLOSE_KEY);
  localStorage.removeItem(PASS_CACHE_KEY);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('паспорт с постоянным адресом у мастера', () => {
  it('на сервере нет ни адреса, ни заказчика, ни ключа', async () => {
    const { pass } = await create();
    const stored = JSON.stringify([...db.docs.values()]);
    expect(stored).toContain(pass.id);
    for (const secret of [pass.key, 'Мира', 'Семёнова', '123-45-67']) expect(stored).not.toContain(secret);
    expect(parseLocation('#b=' + pass.id + '.' + pass.key).link?.kind).toBe('pass');
  });

  it('после записи о работе паспорт обновляется по тому же адресу', async () => {
    const { pass, view } = await create();
    expect(screen.queryByRole('button', { name: 'Обновить паспорт' })).toBeNull();
    await write('Заменено УЗО кухни');
    expect(await screen.findByText('Есть изменения')).toBeTruthy();
    await press('Обновить паспорт');
    await screen.findByText(/^Обновлён/);
    expect(address()).toEqual(pass);
    view.unmount();
    open(pass);
    expect(await screen.findByText('Заменено УЗО кухни')).toBeTruthy();
  });

  it('новый владелец получает новый адрес, старый закрывается', async () => {
    const { pass } = await create();
    await press('Передать новому владельцу');
    await press('Выдать новый адрес');
    await waitFor(() => expect(address().id).not.toBe(pass.id));
    expect(await lookPass(pass.id)).toBeNull();
    expect(await lookPass(address().id)).not.toBeNull();
    expect(mine().pass?.id).toBe(address().id);
  });

  it('если старый адрес не закрылся сразу, он закроется при следующей связи', async () => {
    const { pass } = await create();
    net.noClose = true;
    await press('Передать новому владельцу');
    await press('Выдать новый адрес');
    expect(await screen.findByText(/Старая ссылка закроется, когда появится связь/)).toBeTruthy();
    expect(await lookPass(pass.id)).not.toBeNull();
    net.noClose = false;
    await act(async () => { await syncLinks(serve, 'u1'); });
    expect(await lookPass(pass.id)).toBeNull();
    expect(readClosing()).toEqual([]);
    expect(await lookPass(address().id)).not.toBeNull();
  });

  it('закрытие доступа убирает адрес из проекта и с сервера', async () => {
    const { pass } = await create();
    await press('Закрыть доступ');
    const box = await screen.findByRole('dialog', { name: 'Закрыть доступ к паспорту?' });
    await act(async () => { fireEvent.click(within(box).getByRole('button', { name: 'Закрыть доступ' })); });
    await screen.findByRole('button', { name: 'Создать паспорт с постоянным адресом' });
    expect(await lookPass(pass.id)).toBeNull();
    expect(mine().pass).toBeUndefined();
  });

  it('паспорт, закрытый на другом устройстве, старым адресом не воскрешается', async () => {
    const { pass } = await create();
    await closeDoc(me, pass.id);
    await write('Осмотр');
    await press('Обновить паспорт');
    expect(await screen.findByText(/закрыли на другом устройстве/)).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Создать паспорт с постоянным адресом' })).toBeTruthy();
    expect([...db.docs.keys()].filter(k => k.includes('/passports/'))).toEqual([]);
  });

  it('без связи создание объясняет причину и ничего не меняет', async () => {
    net.down = true;
    render(<Master start={flat()} />);
    await press('Создать паспорт с постоянным адресом');
    expect(await screen.findByText(/Нет связи с сервером/)).toBeTruthy();
    expect(mine().pass).toBeUndefined();
  });

  it('удаление проекта и аккаунта закрывает паспорт', async () => {
    const { pass, view } = await create();
    closeWithProject(mine());
    await waitFor(async () => expect(await lookPass(pass.id)).toBeNull());
    view.unmount();
    const next = await create();
    await wipe(me);
    expect(await lookPass(next.pass.id)).toBeNull();
  });

  it('подсказывает указать телефон, если вызвать мастера будет нечем', async () => {
    render(<Master start={flat()} brand={{ ...lib, brand: { ...lib.brand, phone: '' } }} />);
    expect(await screen.findByRole('button', { name: 'Указать телефон' })).toBeTruthy();
  });

  it('удалённую запись можно вернуть', async () => {
    await create();
    await write('Протянуты клеммы');
    await press('Удалить запись: Протянуты клеммы');
    expect(mine().log).toBeUndefined();
    await press('Вернуть');
    expect(mine().log?.[0].text).toBe('Протянуты клеммы');
  });
});

describe('страница владельца', () => {
  it('показывает щиток, историю и вызов мастера, но не имя заказчика', async () => {
    const { pass, view } = await create();
    view.unmount();
    open(pass);
    expect(await screen.findByRole('heading', { name: 'Паспорт электрощита' })).toBeTruthy();
    expect(screen.queryByText(/Семёнова/)).toBeNull();
    expect(screen.getByRole<HTMLAnchorElement>('link', { name: 'Позвонить' }).getAttribute('href')).toBe('tel:+375291234567');
    await press('Написать');
    fireEvent.click(screen.getByLabelText('Плановая проверка'));
    fireEvent.change(screen.getByLabelText('Подробности'), { target: { value: 'После ремонта' } });
    const msg = 'Здравствуйте! Нужен электрик: плановая проверка щитка. После ремонта. Адрес: Минск, Мира 5.';
    expect(screen.getByText(t => t.startsWith(msg))).toBeTruthy();
    expect(decodeURIComponent(screen.getByRole<HTMLAnchorElement>('link', { name: 'Telegram' }).getAttribute('href') ?? '')).toContain(msg);
    expect(document.title).toBe('Паспорт щитка: Минск, Мира 5');
  });

  it('открывается без интернета после первого просмотра', async () => {
    const { pass, view } = await create();
    view.unmount();
    const a = open(pass);
    await screen.findByRole('heading', { name: 'Паспорт электрощита' });
    await waitFor(() => expect(keptPass(pass.id)).not.toBeNull());
    a.unmount();
    net.down = true;
    open(pass);
    expect(await screen.findByText(/Показан сохранённый паспорт/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Паспорт электрощита' })).toBeTruthy();
  });

  it('закрытый паспорт не показывается и стирается с телефона', async () => {
    const { pass, view } = await create();
    view.unmount();
    const a = open(pass);
    await waitFor(() => expect(keptPass(pass.id)).not.toBeNull());
    a.unmount();
    await closeDoc(me, pass.id);
    open(pass);
    expect(await screen.findByText('Паспорт недоступен')).toBeTruthy();
    expect(keptPass(pass.id)).toBeNull();
  });

  it('у мастера своя ссылка на устройстве не копится', async () => {
    const { pass, view } = await create();
    view.unmount();
    open(pass, true);
    await screen.findByRole('heading', { name: 'Паспорт электрощита' });
    await act(async () => { await Promise.resolve(); });
    expect(keptPass(pass.id)).toBeNull();
  });

  it('чужой ключ, обрыв связи и новая версия объясняются словами', async () => {
    const { pass, view } = await create();
    view.unmount();
    const a = open({ ...pass, key: 'A'.repeat(22) });
    expect(await screen.findByText('Ссылка неполная')).toBeTruthy();
    a.unmount();
    net.down = true;
    const b = open(pass);
    expect(await screen.findByText('Не удалось загрузить паспорт')).toBeTruthy();
    net.down = false;
    await press('Загрузить ещё раз');
    expect(await screen.findByRole('heading', { name: 'Паспорт электрощита' })).toBeTruthy();
    b.unmount();
    localStorage.removeItem(PASS_CACHE_KEY);
    const p = flat();
    const packed = passPage(p, calcAll(p.lines, p.cfg), lib.brand, 5);
    const share = await import('../../core/share');
    const text = share.packJson({ k: 'pass', p: { ...share.slimProject(packed.p), schema: 9999 }, log: [], master: packed.master, at: 5 });
    await keepPass(me, { id: pass.id, data: await sealLive(pass, 'pass', text), first: false });
    open(pass);
    expect(await screen.findByText('Нужна новая версия Ampli')).toBeTruthy();
    expect(packPass(packed)).toBeTruthy();
  });

  it('проект из паспорта открывается в Ampli', async () => {
    const { pass, view } = await create();
    view.unmount();
    const { onClose } = open(pass);
    await press('Открыть проект в Ampli');
    expect((onClose.mock.calls[0][0] as Project).lines.length).toBe(flat().lines.length);
  });
});

describe('паспорт в «Приёмке» и в печати', () => {
  const sheet = (p: Project) => render(
    <LibContext.Provider value={{ lib, dispatch: () => undefined }}>
      <WorkSheet open tab="docs" onClose={() => undefined} p={p} a={calcAll(p.lines, p.cfg)} dispatch={() => undefined} onPrint={() => undefined} />
    </LibContext.Provider>
  );

  it('без входа объясняет, что даёт аккаунт, а в примере молчит', async () => {
    const { unmount } = sheet(flat());
    expect(await screen.findByText(/С аккаунтом у паспорта будет постоянный адрес/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Создать паспорт с постоянным адресом' })).toBeNull();
    unmount();
    sheet({ ...flat(), sample: true });
    expect(screen.queryByText(/С аккаунтом у паспорта/)).toBeNull();
  });

  it('наклейка есть в списке документов, только когда создан адрес', () => {
    const { unmount } = sheet(flat());
    expect(screen.queryByText('Наклейка паспорта на дверцу')).toBeNull();
    unmount();
    sheet({ ...flat(), pass: { id: 'i'.repeat(22), key: 'k'.repeat(22), at: 5, mark: 'm' } });
    fireEvent.click(screen.getByRole('button', { name: /^Ещё \d+ документ/ }));
    expect(screen.getByText('Наклейка паспорта на дверцу')).toBeTruthy();
  });

  it('печатный паспорт и наклейка несут короткий адрес, имя и телефон мастера', async () => {
    const p: Project = { ...flat(), pass: { id: 'i'.repeat(22), key: 'k'.repeat(22), at: 5, mark: 'm' }, log: [{ id: 'g1', date: '2026-12-20', text: 'Протянуты клеммы' }] };
    const code = qrShape(window.location.href.split('#')[0] + '#b=' + 'i'.repeat(22) + '.' + 'k'.repeat(22));
    const show = (mode: 'passport' | 'door') => render(<LibContext.Provider value={{ lib, dispatch: () => undefined }}><PrintDoc p={p} a={calcAll(p.lines, p.cfg)} mode={mode} /></LibContext.Provider>).container;
    const doc = show('passport');
    expect(doc.textContent).toContain('Протянуты клеммы');
    const door = show('door');
    expect(door.textContent).toContain('+375 29 123-45-67');
    expect(door.textContent).toContain('ИП Петров Пётр Петрович');
    expect(code?.path).toBeTruthy();
    for (const x of [doc, door]) await waitFor(() => expect(x.querySelector('.qr path')?.getAttribute('d')).toBe(code?.path));
  });
});
