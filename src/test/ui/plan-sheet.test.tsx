import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { btn, change, click, dlg, isOpen, toastText } from './util';
import { stored } from '../stored';
import type { Line, Room } from '../../core/types';

vi.setConfig({ testTimeout: 60000 });

const byLabel = (d: HTMLElement, l: string): HTMLElement => within(d).getByLabelText(l);

const openPlan = (): HTMLElement => {
  click(document.querySelector('.appbar') as HTMLElement, 'Проекты');
  const d = dlg('Проекты');
  click(d, '+ Новый проект');
  click(d, /По планировке/);
  return dlg('Черновик по планировке');
};

describe('PlanSheet', () => {
  it('fills the project form, reads the description and creates a draft project', () => {
    render(<App />);
    const d = openPlan();
    change(byLabel(d, 'Название'), 'Квартира Ивановых');
    change(byLabel(d, 'Объект, адрес'), 'Минск, Притыцкого 101-45');
    change(byLabel(d, 'Заказчик'), 'Иванов');
    click(d, 'Дальше: планировка');
    change(byLabel(d, 'Коротко о квартире и пожеланиях заказчика'), 'Трёшка, раздельный санузел, индукция, бойлер, тёплый пол в ванной');
    act(() => {});
    expect(d.textContent).toContain('Найдено в описании');
    expect((d.querySelector('input[aria-label="Жилые комнаты, количество"]') as HTMLInputElement).value).toBe('3');
    click(d, 'Меньше: Жилые комнаты');
    expect((d.querySelector('input[aria-label="Жилые комнаты, количество"]') as HTMLInputElement).value).toBe('2');
    click(d, 'Собрать черновик');
    expect(d.textContent).toContain('Учтено из описания');
    expect(d.querySelectorAll('.plan-row').length).toBeGreaterThan(5);
    click(d, 'Создать проект');
    expect(isOpen('Черновик по планировке')).toBe(false);
    const p = stored().list.find(x => x.name === 'Квартира Ивановых');
    expect(p).toMatchObject({ address: 'Минск, Притыцкого 101-45', client: 'Иванов' });
    expect(p?.rooms?.map((r: Room) => r.name)).toEqual(expect.arrayContaining(['Гостиная', 'Спальня', 'Кухня', 'Ванная', 'Туалет']));
    expect(p?.lines.some((l: Line) => l.wet && l.zone === 'Ванная')).toBe(true);
    expect(stored().cur).toBe(p?.id);
    expect(toastText()).toContain('Создан проект: Квартира Ивановых');
  });

  it('blocks the next step until the allocated power is valid and goes back by steps', () => {
    render(<App />);
    const d = openPlan();
    change(byLabel(d, 'Выделенная мощность, кВт'), '0');
    expect((btn(d, 'Дальше: планировка') as HTMLButtonElement).disabled).toBe(true);
    change(byLabel(d, 'Выделенная мощность, кВт'), '12');
    click(d, 'Дальше: планировка');
    click(d, 'Назад');
    expect(byLabel(d, 'Название')).toBeTruthy();
  });

  it('shows the photo and refuses files that are not images', () => {
    const url = vi.fn(() => 'blob:plan');
    Object.assign(URL, { createObjectURL: url, revokeObjectURL: vi.fn() });
    render(<App />);
    const d = openPlan();
    click(d, 'Дальше: планировка');
    const input = d.querySelector('.plan-file') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['x'], 'plan.txt', { type: 'text/plain' })] } });
    expect(toastText()).toContain('Это не изображение');
    fireEvent.change(input, { target: { files: [new File(['x'], 'plan.png', { type: 'image/png' })] } });
    expect(d.querySelector('.plan-pic img')?.getAttribute('src')).toBe('blob:plan');
    click(d, 'Убрать');
    expect(d.querySelector('.plan-pic')).toBeNull();
  });
});
