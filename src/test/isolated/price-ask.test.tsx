import { useEffect, useReducer, useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CloudAsk, CloudReply } from '../../cloud/protocol';
import { CloudError } from '../../cloud/rest';
import { closeLink, links, look, markSeen, publish, sendReply } from '../../cloud/liverest';
import { fakeFirestore, fetchFrom } from '../firestore';
import type { Project } from '../../core/types';
import type { Quote } from '../../core/priceask';
import { packQuote, readAskHash } from '../../core/priceask';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { calcAll } from '../../core/calc';
import { sealReplies } from '../../core/live';
import { freshCloud } from '../../core/cloudtypes';
import type { Lib } from '../../store/lib';
import { emptyLib, libReducer } from '../../store/lib';
import { LibContext } from '../../store/LibContext';
import { init, reducer } from '../../store/reducer';
import { saveCloud, setCloudHand } from '../../store/cloudstate';
import { ASK_DRAFTS_KEY, askDraft } from '../../store/askdrafts';
import { LIVE_CLOSE_KEY, readClosing, setLiveLinks } from '../../store/livelinks';

const me = { uid: 'u1', token: 'u1' };
const net = vi.hoisted(() => ({ down: false, code: 'offline' }));

const serve = async (m: CloudAsk): Promise<CloudReply> => {
  if (net.down) return { ok: false, code: net.code as 'offline' };
  try {
    switch (m.do) {
      case 'who': return { ok: true, value: { id: 'u1', email: 'a@b.by', name: '', phone: '' } };
      case 'look': return { ok: true, value: await look(m.id) };
      case 'seen': return { ok: true, value: await markSeen(m.id) };
      case 'reply': return { ok: true, value: await sendReply(m.id, m.data, m.n) };
      case 'links': return { ok: true, value: await links(me) };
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

import { AskTab } from '../../ui/parts';
import { ShopSheet } from '../../ui/ShopSheet';
import { AskView } from '../../ui/AskView';
import { Toaster } from '../../ui/common';
import { saveAccount } from '../../ui/account';
import { dismissToast } from '../../ui/toast';
import { closeWithProject } from '../../cloud/live';
import { parseLocation } from '../../app/location';

let db = fakeFirestore();
const shown: { p: Project | null; lib: Lib | null } = { p: null, lib: null };
const mine = (): Project => shown.p as Project;

function Master({ start }: { start: Project }) {
  const [state, dispatch] = useReducer(reducer, { list: [start], cur: start.id }, init);
  const [lib, libDispatch] = useReducer(libReducer, undefined, () => ({ ...emptyLib(), brand: { ...emptyLib().brand, name: 'Иванов Иван', phone: '+375 29 111-22-33' } }));
  const [n, setN] = useState(0);
  const p = state.list[0];
  useEffect(() => { Object.assign(shown, { p, lib }); }, [p, lib]);
  return (
    <LibContext.Provider value={{ lib, dispatch: libDispatch }}>
      <ShopSheet key={n} open onClose={() => undefined} p={p} a={calcAll(p.lines, p.cfg, p)} dispatch={dispatch} tab="ask" onTab={() => undefined} />
      <button onClick={() => dispatch({ t: 'delLine', id: p.lines[0].id })}>правка</button>
      <button onClick={() => setN(n + 1)}>заново</button>
      <Toaster />
    </LibContext.Provider>
  );
}

const flat = (): Project => newProject({ ...sample(), sample: false, address: 'Минск, Мира 5', client: 'Петров Пётр' }, 'Квартира Петровых');
const press = async (name: string | RegExp) => {
  const button = await screen.findByRole('button', { name });
  await act(async () => { fireEvent.click(button); });
};
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label, { selector: 'input, textarea' }), { target: { value } });

const create = async (shop = 'Мир света', note = '') => {
  await press('Новая заявка');
  type('Магазин', shop);
  if (note) type('Комментарий для магазина', note);
  await press('Создать заявку');
  return waitFor(() => {
    const x = mine().asks?.find(a => a.shop === shop);
    if (!x) throw new Error('no request');
    return x;
  });
};
const open = async () => {
  render(<Master start={flat()} />);
  await screen.findByRole('button', { name: 'Новая заявка' });
};
const answer = async (x: { id: string; key: string }, quote: Omit<Quote, 'at'>, n = 1) => {
  await sendReply(x.id, await sealReplies(x, [packQuote({ at: Date.now(), ...quote })]), n);
};
const spec = async (x: { id: string; key: string }) => {
  const { unpackAsk } = await import('../../core/priceask');
  const { openLive } = await import('../../core/live');
  const page = unpackAsk(await openLive(x, 'ask', (await look(x.id))?.data ?? '') ?? '');
  if (!page) throw new Error('no page');
  return page;
};

beforeEach(async () => {
  db = fakeFirestore();
  net.down = false;
  net.code = 'offline';
  vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'demo.firebaseapp.com');
  vi.stubGlobal('fetch', fetchFrom(db));
  saveCloud(freshCloud('u1'));
  setCloudHand(null);
  setLiveLinks(null);
  saveAccount({ email: 'a@b.by', name: '', phone: '' });
  localStorage.removeItem(LIVE_CLOSE_KEY);
  localStorage.removeItem(ASK_DRAFTS_KEY);
  act(() => dismissToast());
  await AskTab.preload();
});
afterEach(() => {
  saveAccount(null);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('заявка у мастера', () => {
  it('без аккаунта предлагает войти, у примера не создаётся', async () => {
    saveAccount(null);
    const { unmount } = render(<Master start={flat()} />);
    expect(await screen.findByRole('button', { name: 'Создать аккаунт' })).toBeTruthy();
    unmount();
    saveAccount({ email: 'a@b.by', name: '', phone: '' });
    render(<Master start={{ ...flat(), sample: true }} />);
    expect(await screen.findByText(/^Это пример/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Новая заявка' })).toBeNull();
  });

  it('уходит список с городом и контактами, но без адреса, заказчика и названия', async () => {
    await open();
    await press('Новая заявка');
    await press('Создать заявку');
    expect(screen.getByText('Впишите, кому отправляете заявку')).toBeTruthy();
    await press('Отмена');
    const x = await create('Мир света', 'Заберу в пятницу');
    const page = await spec(x);
    expect(page).toMatchObject({ shop: 'Мир света', city: 'Минск', note: 'Заберу в пятницу', from: { name: 'ИП Иванов Иван', phone: '+375 29 111-22-33' } });
    expect(page.items.length).toBeGreaterThan(5);
    expect(JSON.stringify(page)).not.toMatch(/Мира 5|Петров/);
    expect(JSON.stringify([...db.docs.values()])).not.toMatch(/Автомат|Мир света|Минск/);
    expect(JSON.stringify([...db.docs.values()])).not.toContain(x.key);
    const text = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Текст сообщения' }).value;
    expect(readAskHash(new URL(text.slice(text.indexOf('http'))).hash)).toEqual({ id: x.id, key: x.key });
  });

  it('позиции можно убрать, пустую заявку создать нельзя', async () => {
    await open();
    await press('Новая заявка');
    type('Магазин', 'Электро');
    const boxes = within(screen.getByRole('dialog', { name: 'Новая заявка' })).getAllByRole('checkbox', { hidden: true });
    boxes.forEach(b => fireEvent.click(b));
    await press('Создать заявку');
    expect(screen.getByText('Оставьте в заявке хотя бы одну позицию')).toBeTruthy();
    fireEvent.click(boxes[0]);
    await press('Создать заявку');
    await waitFor(() => expect(mine().asks).toHaveLength(1));
    const x = mine().asks?.[0];
    if (!x) throw new Error('no request');
    expect((await spec(x)).items).toHaveLength(1);
    expect(x.skip).toHaveLength(boxes.length - 1);
  });

  it('видит просмотр, после правки обновляет заявку по той же ссылке', async () => {
    await open();
    const x = await create();
    expect(await screen.findByText('Ещё не открывали')).toBeTruthy();
    await markSeen(x.id);
    await press('заново');
    expect(await screen.findByText(/^Открыли/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Обновить заявку' })).toBeNull();
    const was = (await spec(x)).items;
    fireEvent.click(screen.getByText('правка'));
    await press('Обновить заявку');
    await waitFor(async () => expect((await spec(x)).items).not.toEqual(was));
    expect(mine().asks).toMatchObject([{ id: x.id, key: x.key }]);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Обновить заявку' })).toBeNull());
  });

  it('сравнивает ответы и подставляет самые низкие цены с отменой', async () => {
    await open();
    const a = await create('Мир света');
    const b = await create('Электро');
    const { items } = await spec(a);
    const [one, two, three] = items;
    await answer(a, { who: 'Анна', note: 'Доставка завтра', lines: [{ name: one.name, price: 10, stock: 'have' }, { name: two.name, price: 5, stock: 'have' }, { name: three.name, stock: 'none' }] });
    await answer(b, { who: '', note: '', lines: [{ name: one.name, price: 12, stock: 'have' }, { name: two.name, price: 4, stock: 'order' }, { name: three.name, price: 7.5, stock: 'have' }] });
    await press('заново');
    const table = await screen.findByRole('table');
    await waitFor(() => expect(within(table).getAllByRole('columnheader')).toHaveLength(4));
    expect(screen.getByText(/^Анна, /)).toBeTruthy();
    expect(screen.getByText('Доставка завтра')).toBeTruthy();
    expect(mine().asks?.map(x => x.got)).toEqual([1, 1]);
    const row = within(table).getByRole('row', { name: new RegExp('^' + one.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) });
    expect(within(row).getByText(', самая низкая цена').closest('td')?.textContent).toContain('10,00');
    await press('Подставить цены в смету');
    expect(shown.lib?.prices).toMatchObject({ [one.name]: 10, [two.name]: 4, [three.name]: 7.5 });
    await press('Отменить');
    expect(shown.lib?.prices).toEqual({});
    fireEvent.click(screen.getByRole('radio', { name: /^Мир света/ }));
    await press('Подставить цены в смету');
    expect(shown.lib?.prices).toEqual({ [one.name]: 10, [two.name]: 5 });
    expect(screen.getByRole('button', { name: 'Скопировать заказ: Мир света' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Скопировать заказ: Электро' })).toBeNull();
  });

  it('не затирает ответ, который пришёл во время правки', async () => {
    await open();
    const x = await create();
    const { items } = await spec(x);
    fireEvent.click(screen.getByText('правка'));
    await answer(x, { who: 'Анна', note: '', lines: [{ name: items[0].name, price: 3, stock: 'have' }] });
    await press('Обновить заявку');
    expect(await screen.findByText(/^Магазин только что прислал цены/)).toBeTruthy();
    await waitFor(() => expect(mine().asks?.[0].quote?.lines).toHaveLength(1));
    await press('Обновить заявку');
    expect(await screen.findByText(/цены на прошлую версию заявки/)).toBeTruthy();
    expect(mine().asks?.[0]).toMatchObject({ quote: { who: 'Анна' } });
    expect(mine().asks?.[0].got).toBeUndefined();
  });

  it('битый ответ не ломает экран и не показывается повторно', async () => {
    await open();
    const x = await create();
    await sendReply(x.id, 'мусор', 1);
    await press('заново');
    expect(await screen.findByText(/не читается/)).toBeTruthy();
    await waitFor(() => expect(mine().asks?.[0].got).toBe(1));
    expect(mine().asks?.[0].quote).toBeUndefined();
  });

  it('удаление закрывает ссылку, без связи заявка остаётся', async () => {
    await open();
    const x = await create();
    net.down = true;
    await press('Удалить');
    await press('Удалить заявку');
    expect(await screen.findByText(/^Нет связи с сервером/)).toBeTruthy();
    expect(mine().asks).toHaveLength(1);
    net.down = false;
    await press('Удалить заявку');
    await waitFor(() => expect(mine().asks).toBeUndefined());
    expect(await look(x.id)).toBeNull();
  });

  it('копия проекта не получает чужие заявки', () => {
    const start = { ...flat(), asks: [{ id: 'A'.repeat(22), key: 'B'.repeat(22), shop: 'Мир света', note: '', at: 1, till: 2, mark: '' }] };
    const state = reducer(init({ list: [start], cur: start.id }), { t: 'dupProject', id: start.id });
    expect(state.list.map(x => x.asks?.length)).toEqual([1, undefined]);
  });

  it('вместе с проектом закрываются все заявки, а без связи закрытие запоминается', async () => {
    await open();
    const a = await create('Мир света');
    const b = await create('Электро');
    net.down = true;
    closeWithProject(mine());
    expect(readClosing().map(c => c.id).sort()).toEqual([a.id, b.id].sort());
    net.down = false;
    closeWithProject(mine());
    await waitFor(() => expect(readClosing()).toEqual([]));
    expect(await look(a.id)).toBeNull();
    expect(await look(b.id)).toBeNull();
  });
});

describe('заявка у магазина', () => {
  const visit = async (note = '') => {
    await open();
    const x = await create('Мир света', note);
    const page = await spec(x);
    cleanup();
    return { x, page };
  };
  const show = async (x: { id: string; key: string }, own = false) => {
    const view = render(<AskView ask={{ id: x.id, key: x.key }} own={own} onClose={() => undefined} />);
    await screen.findByRole('heading', { name: 'Заявка на материалы для щитка' });
    return view;
  };
  const price = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp('^Цена.*: ' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') });
  const read = async (x: { id: string; key: string }) => {
    const { openReplies } = await import('../../core/live');
    const { unpackQuote } = await import('../../core/priceask');
    const list = await openReplies(x, (await look(x.id))?.reply ?? '');
    return { n: list.length, quote: unpackQuote(list[0] ?? '') };
  };

  it('ссылка разбирается как заявка', () => {
    expect(parseLocation('#z=' + 'A'.repeat(22) + '.' + 'B'.repeat(22)).link?.kind).toBe('ask');
    expect(parseLocation('#z=коротко').link).toEqual({ kind: 'ask', data: '#z=коротко' });
  });

  it('вписывает цены, проверяет число и отправляет мастеру', async () => {
    const { x, page } = await visit('Заберу в пятницу');
    await show(x);
    expect(screen.getByText('Заберу в пятницу')).toBeTruthy();
    expect(screen.getByRole('link', { name: '+375 29 111-22-33' }).getAttribute('href')).toBe('tel:+375291112233');
    await press('Отправить цены мастеру');
    expect(await screen.findByText(/^Впишите хотя бы одну цену/)).toBeTruthy();
    const [one, two, three] = page.items;
    fireEvent.change(price(one.name), { target: { value: 'дорого' } });
    await press('Отправить цены мастеру');
    expect(await screen.findByText(/^Исправьте цену в строке 1/)).toBeTruthy();
    expect(price(one.name).getAttribute('aria-invalid')).toBe('true');
    fireEvent.change(price(one.name), { target: { value: '1 012,5 руб.' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Наличие: ' + two.name }), { target: { value: 'none' } });
    expect(price(two.name).disabled).toBe(true);
    fireEvent.change(price(three.name), { target: { value: '7' } });
    expect(screen.queryByRole('textbox', { name: 'Аналог или срок: ' + three.name })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Примечание: ' + three.name }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Аналог или срок: ' + three.name }), { target: { value: 'EKF' } });
    type('Кто ответил', 'Анна');
    await press('Отправить цены мастеру');
    expect(await screen.findByText('Цены отправлены мастеру')).toBeTruthy();
    expect((await read(x)).quote).toMatchObject({ who: 'Анна', lines: [{ name: one.name, price: 1012.5, stock: 'have' }, { name: two.name, stock: 'none' }, { name: three.name, price: 7, stock: 'have', note: 'EKF' }] });
    fireEvent.change(price(three.name), { target: { value: '8' } });
    await press('Отправить исправленные цены');
    await waitFor(async () => expect((await look(x.id))?.n).toBe(2));
    const last = await read(x);
    expect(last.n).toBe(1);
    expect(last.quote?.lines[2].price).toBe(8);
  });

  it('колонка из Excel заполняет цены по порядку, Enter ведёт к следующей', async () => {
    const { x, page } = await visit();
    await show(x);
    const [one, two, three, four] = page.items;
    fireEvent.paste(price(two.name), { clipboardData: { getData: () => '5,40\r\n\r\n12\r\n' } });
    expect(price(one.name).value).toBe('');
    expect(price(two.name).value).toBe('5,40');
    expect(price(three.name).value).toBe('');
    expect(price(four.name).value).toBe('12');
    price(one.name).focus();
    fireEvent.keyDown(price(one.name), { key: 'Enter' });
    expect(document.activeElement).toBe(price(two.name));
  });

  it('вписанное переживает перезагрузку и пропадает не раньше отправки', async () => {
    const { x, page } = await visit();
    const { unmount } = await show(x);
    fireEvent.change(price(page.items[0].name), { target: { value: '15' } });
    await waitFor(() => expect(askDraft(x.id)?.rows[page.items[0].name].price).toBe('15'));
    unmount();
    await show(x);
    expect(price(page.items[0].name).value).toBe('15');
  });

  it('если мастер изменил заявку, показывает новый список и сохраняет цены', async () => {
    const { x, page } = await visit();
    await show(x);
    fireEvent.change(price(page.items[0].name), { target: { value: '15' } });
    const { publishAsk } = await import('../../cloud/ask');
    await publishAsk({ ...x }, { ...page, items: [...page.items.slice(0, 3), { name: 'Новая позиция', qty: '2 шт', n: 2, unit: 'шт' }] }, []);
    await press('Отправить цены мастеру');
    expect(await screen.findByText(/^Мастер изменил заявку/)).toBeTruthy();
    expect(await screen.findByText('Новая позиция')).toBeTruthy();
    expect(price(page.items[0].name).value).toBe('15');
    expect((await look(x.id))?.n).toBe(0);
    await press('Отправить цены мастеру');
    await waitFor(async () => expect((await look(x.id))?.n).toBe(1));
  });

  it('без связи цены не теряются, закрытая заявка так и называется', async () => {
    const { x, page } = await visit();
    await show(x);
    fireEvent.change(price(page.items[0].name), { target: { value: '15' } });
    net.down = true;
    await press('Отправить цены мастеру');
    expect(await screen.findByText(/^Цены не отправлены/)).toBeTruthy();
    expect(price(page.items[0].name).value).toBe('15');
    net.down = false;
    await closeLink(me, x.id);
    await press('Отправить цены мастеру');
    expect(await screen.findByRole('heading', { name: 'Заявка закрыта' })).toBeTruthy();
  });

  it('своя заявка только для просмотра и не отмечается открытой', async () => {
    const { x } = await visit();
    await show(x, true);
    expect(screen.getByText(/^Это ваша заявка/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Отправить/ })).toBeNull();
    expect((await look(x.id))?.seen).toBeNull();
  });
});

