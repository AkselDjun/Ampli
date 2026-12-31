import { afterEach, expect, it, vi } from 'vitest';
import { Device, inCloud, make, openNet } from '../devices';

afterEach(() => vi.unstubAllGlobals());

it('пока отметки аккаунта некуда записать, правки не плодят копии проекта', async () => {
  const net = openNet();
  const a = new Device([make('a', 'Дом')]);
  await a.sync();
  expect(a.view.phase).toBe('ok');
  a.full = true;
  for (let i = 0; i < 4; i++) {
    a.rename('a', 'адрес ' + i);
    expect(await a.sync()).toBe('full');
  }
  expect(a.view.phase).toBe('full');
  expect(a.names()).toEqual(['Дом']);
  expect(inCloud(net, 'u1')).toHaveLength(1);
  a.full = false;
  await a.sync();
  expect(a.view.phase).toBe('ok');
  expect(a.names()).toEqual(['Дом']);
  expect(inCloud(net, 'u1')[0].data).toContain('адрес 3');
});

it('правки двух устройств при переполненном хранилище дают одну вторую версию, а не много', async () => {
  openNet();
  const a = new Device([make('a', 'Дом')]);
  await a.sync();
  const b = new Device([make('b', 'Дача')]);
  await b.sync();
  a.rename('a', 'с телефона');
  b.rename('a', 'с компьютера');
  await a.sync();
  b.full = true;
  for (let i = 0; i < 3; i++) await b.sync();
  expect(b.names()).toEqual(['Дача', 'Дом']);
  b.full = false;
  await b.sync();
  await b.sync();
  expect(b.names()).toEqual(['Дача', 'Дом', 'Дом (другая версия)']);
});
