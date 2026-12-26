import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { CloudAsk, CloudReply } from '../../cloud/protocol';
import { look, markSeen, publish } from '../../cloud/liverest';
import { packAsk } from '../../core/priceask';
import { sealLive } from '../../core/live';
import { fakeFirestore, fetchFrom } from '../firestore';

vi.mock('../../cloud/port', () => ({
  openPort: () => ({
    ask: async (m: CloudAsk): Promise<CloudReply> => {
      if (m.do === 'look') return { ok: true, value: await look(m.id) };
      if (m.do === 'seen') return { ok: true, value: await markSeen(m.id) };
      return { ok: false, code: 'failed' };
    },
    close: () => undefined
  })
}));
vi.mock('../../ui/account', async load => ({ ...(await load<typeof import('../../ui/account')>()), ACCOUNT_ON: true }));

import { AskView } from '../../ui/AskView';

const link = { id: 'A'.repeat(22), key: 'B'.repeat(22) };
const names = ['Автомат 1P C16', 'Автомат 1P C10', 'УЗО 2P 40 А 30 мА'];

const show = async () => {
  const data = await sealLive(link, 'ask', packAsk({ items: names.map(name => ({ name, n: 1, qty: '', unit: 'шт' })), shop: 'Мир света', from: { name: 'ИП Токарев', phone: '+375 29 111-22-33', email: '' }, city: 'Минск', note: '', at: Date.now() } as Parameters<typeof packAsk>[0]));
  await publish({ uid: 'u1', token: 'u1' }, { id: link.id, data, till: Date.now() + 86400000, n: 0 } as Parameters<typeof publish>[1]);
  render(<AskView ask={link} own={false} onClose={() => undefined} />);
  await screen.findByRole('heading', { name: 'Заявка на материалы для щитка' });
};
const paste = (text: string) => fireEvent.paste(document.querySelector('.price-in') as HTMLElement, { clipboardData: { getData: () => text } });
const prices = () => [...document.querySelectorAll<HTMLInputElement>('.price-in')].map(x => x.value);

beforeEach(() => {
  vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'demo.firebaseapp.com');
  vi.stubGlobal('fetch', fetchFrom(fakeFirestore()));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('колонка цен из Excel в заявке магазину', () => {
  it('без шапки цены встают на свои строки', async () => {
    await show();
    paste('6,70\n6,50\n46\n');
    expect(prices()).toEqual(['6,70', '6,50', '46']);
  });

  it('с шапкой «Цена» цены встают на свои строки, а не на соседние', async () => {
    await show();
    paste('Цена\n6,70\n6,50\n46\n');
    expect(prices()).toEqual(['6,70', '6,50', '46']);
  });
});
