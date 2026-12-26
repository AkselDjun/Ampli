import { afterEach, expect, it, vi } from 'vitest';
import { wipe } from '../../cloud/rest';
import { Device, inCloud, make, openNet } from '../devices';

afterEach(() => vi.unstubAllGlobals());

const live = (net: ReturnType<typeof openNet>) => inCloud(net, 'u1').filter(x => !x.gone && x.data).map(x => x.id);

it('после удаления аккаунта второе устройство не записывает проекты на сервер заново', async () => {
  const net = openNet();
  const phone = new Device([make('petrov', 'Квартира Петровых')]);
  await phone.sync();
  const laptop = new Device([make('empty', 'Пустой')]);
  await laptop.sync();
  await phone.sync();
  expect(live(net)).toContain('petrov');

  await wipe({ uid: 'u1', token: 'u1' });
  laptop.gone = true;
  expect(live(net)).toEqual([]);

  laptop.rename('petrov', 'Минск, ул. Мира, 5');
  expect(await laptop.sync()).toBe('signed-out');
  expect(live(net)).toEqual([]);
  expect(laptop.text()).toContain('ул. Мира');
});
