import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { btn, change, click, dlg, isOpen, toastText } from './util';
import { stored } from '../stored';
import type { Line, Room } from '../../core/types';

vi.setConfig({ testTimeout: 60000 });

const byLabel = (d: HTMLElement, l: string): HTMLElement => within(d).getByLabelText(l);

const createProject = (): HTMLElement => {
  click(document.querySelector('.appbar') as HTMLElement, 'Проекты');
  const d = dlg('Проекты');
  click(d, '+ Новый проект');
  click(d, /2-комнатная/);
  return d;
};

describe('PlanSheet', () => {
  it('offers the floor plan after the usual project form and replaces template groups with the draft', () => {
    render(<App />);
    const pr = createProject();
    expect(pr.textContent).toContain('Есть планировка квартиры?');
    change(within(pr).getByLabelText('Объект, адрес'), 'Минск, Притыцкого 101-45');
    click(pr, 'Загрузить планировку');
    const d = dlg('Черновик по планировке');
    change(byLabel(d, 'Коротко о квартире и пожеланиях заказчика'), 'Трёшка, раздельный санузел, индукция, бойлер, тёплый пол в ванной');
    act(() => {});
    expect(d.textContent).toContain('Найдено в описании');
    expect((d.querySelector('input[aria-label="Жилые комнаты, количество"]') as HTMLInputElement).value).toBe('3');
    click(d, 'Меньше: Жилые комнаты');
    expect((d.querySelector('input[aria-label="Жилые комнаты, количество"]') as HTMLInputElement).value).toBe('2');
    click(d, 'Собрать черновик');
    expect(d.textContent).toContain('Учтено из описания');
    expect(d.querySelectorAll('.plan-row').length).toBeGreaterThan(5);
    click(d, 'Заменить группы');
    expect(isOpen('Черновик по планировке')).toBe(true);
    click(d, /Заменить \d+ групп/);
    expect(isOpen('Черновик по планировке')).toBe(false);
    const p = stored().list.find(x => x.id === stored().cur);
    expect(p?.address).toBe('Минск, Притыцкого 101-45');
    expect(p?.rooms?.map((r: Room) => r.name)).toEqual(expect.arrayContaining(['Гостиная', 'Спальня', 'Кухня', 'Ванная', 'Туалет']));
    expect(p?.lines.some((l: Line) => l.wet && l.zone === 'Ванная')).toBe(true);
    expect(p?.lines.some((l: Line) => l.apps.some(a => a.name === 'Индукционная варочная панель'))).toBe(true);
    expect(toastText()).toContain('Группы собраны по планировке');
  });

  it('keeps the manual way: the offer can be dismissed and groups stay as in the template', () => {
    render(<App />);
    const pr = createProject();
    const before = stored().list.find(x => x.id === stored().cur)?.lines.length;
    click(pr, 'Заполню сам');
    expect(pr.textContent).not.toContain('Есть планировка квартиры?');
    expect(stored().list.find(x => x.id === stored().cur)?.lines.length).toBe(before);
  });

  it('shows the photo and refuses files that are not images', () => {
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:plan'), revokeObjectURL: vi.fn() });
    render(<App />);
    click(createProject(), 'Загрузить планировку');
    const d = dlg('Черновик по планировке');
    const input = d.querySelector('.plan-file') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['x'], 'plan.txt', { type: 'text/plain' })] } });
    expect(toastText()).toContain('Это не изображение');
    fireEvent.change(input, { target: { files: [new File(['x'], 'plan.png', { type: 'image/png' })] } });
    expect(d.querySelector('.plan-pic img')?.getAttribute('src')).toBe('blob:plan');
    click(d, 'Убрать');
    expect(d.querySelector('.plan-pic')).toBeNull();
    expect(btn(d, 'Собрать черновик')).toBeTruthy();
  });
});
