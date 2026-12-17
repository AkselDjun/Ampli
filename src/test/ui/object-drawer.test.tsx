import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../ui/App';
import { KEY } from '../../store/storage';
import { sampleProject } from '../../core/project';
import { stored } from '../stored';
import { isOpen, toastText } from './util';

vi.setConfig({ testTimeout: 60000 });

const seed = (extra: object = {}) => {
  const p = { ...sampleProject(), sample: false, name: 'Квартира Петрова', address: 'Гродно, ул. Советская, 5', client: 'Петров П. П.', ...extra };
  localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
  return p;
};

const panel = () => screen.getByRole('dialog', { name: 'Объект и инструменты' });
const open = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: /^Объект и инструменты/ }));
  return within(panel());
};

describe('боковая панель «Объект и инструменты»', () => {
  it('показывает адрес, заказчика, сеть и этап объекта со следующим шагом', async () => {
    seed();
    const user = userEvent.setup();
    render(<App />);
    const d = await open(user);
    expect(d.getByText('Квартира Петрова')).toBeTruthy();
    expect(d.getByText('Гродно, ул. Советская, 5')).toBeTruthy();
    expect(d.getByText('Петров П. П.')).toBeTruthy();
    expect(d.getByText('этап 1 из 5')).toBeTruthy();
    expect(d.getByText('Нарушений нет: отправьте смету заказчику')).toBeTruthy();
    await user.click(d.getByRole('button', { name: 'Открыть смету' }));
    expect(screen.queryByRole('dialog', { name: 'Объект и инструменты' })).toBeNull();
    expect(isOpen('Смета')).toBe(true);
  });

  it('меняет этап из панели и не закрывает её', async () => {
    seed();
    const user = userEvent.setup();
    render(<App />);
    const d = await open(user);
    await user.click(d.getByRole('button', { name: 'Этап: Расчёт. Сменить этап' }));
    await user.click(screen.getByRole('menuitem', { name: /^Монтаж/ }));
    expect(stored().list[0].stage).toBe(2);
    expect(within(panel()).getByText('этап 3 из 5')).toBeTruthy();
    await user.click(within(panel()).getByRole('button', { name: 'Этап: Монтаж. Сменить этап' }));
    await user.click(screen.getByRole('menuitem', { name: /^Открыть замеры/ }));
    expect(screen.queryByRole('dialog', { name: 'Объект и инструменты' })).toBeNull();
    expect(isOpen('Щиток')).toBe(true);
  });

  it('прячет адрес и заказчика, пока они не заполнены, и не показывает этап у примера', async () => {
    const user = userEvent.setup();
    render(<App />);
    const d = await open(user);
    expect(d.queryByText('Адрес')).toBeNull();
    expect(d.queryByText('Заказчик')).toBeNull();
    expect(d.queryByRole('button', { name: /^Этап:/ })).toBeNull();
  });

  it('открывает смету по «Ссылке заказчику» и сохраняет файл проекта', async () => {
    seed();
    const create = vi.fn(() => 'blob:x');
    (URL as unknown as Record<string, unknown>).createObjectURL = create;
    (URL as unknown as Record<string, unknown>).revokeObjectURL = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const user = userEvent.setup();
    render(<App />);
    await user.click((await open(user)).getByRole('button', { name: 'Файл проекта' }));
    expect(create).toHaveBeenCalled();
    expect(clickSpy).toHaveBeenCalled();
    expect(toastText()).toBe('Файл сохранён');
    await user.click((await open(user)).getByRole('button', { name: 'Ссылка заказчику' }));
    expect(isOpen('Смета')).toBe(true);
    clickSpy.mockRestore();
  });
});
