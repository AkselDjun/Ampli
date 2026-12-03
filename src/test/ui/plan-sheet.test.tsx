import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { btn, change, click, dlg, isOpen, toastText } from './util';
import { stored } from '../stored';
import type { Line, Room } from '../../core/types';

vi.setConfig({ testTimeout: 60000 });

const byLabel = (d: HTMLElement, l: string): HTMLElement => within(d).getByLabelText(l);

const pick = (d: HTMLElement, name: string | RegExp) => fireEvent.click(within(d).getByRole('radio', { name }));

const openNew = (): HTMLElement => {
  click(document.querySelector('.appbar') as HTMLElement, 'Проекты');
  click(dlg('Проекты'), '+ Новый проект');
  return dlg('Новый проект');
};

describe('PlanSheet', () => {
  it('starts a new project from the floor plan right away: address and client stay, groups come from the draft', () => {
    render(<App />);
    const np = openNew();
    expect((within(np).getByRole('radio', { name: /По планировке/ }) as HTMLInputElement).checked).toBe(true);
    change(byLabel(np, 'Адрес квартиры'), 'Минск, Притыцкого 101-45');
    change(byLabel(np, 'Заказчик'), 'Иванов И. И.');
    click(np, 'Создать и добавить фото');
    expect(isOpen('Новый проект')).toBe(false);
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
    click(d, 'Добавить группы');
    expect(isOpen('Черновик по планировке')).toBe(false);
    const p = stored().list.find(x => x.id === stored().cur);
    expect(p?.name).toBe('Минск, Притыцкого 101-45');
    expect(p?.address).toBe('Минск, Притыцкого 101-45');
    expect(p?.client).toBe('Иванов И. И.');
    expect(p?.rooms?.map((r: Room) => r.name)).toEqual(expect.arrayContaining(['Гостиная', 'Спальня', 'Кухня', 'Ванная', 'Туалет']));
    expect(p?.lines.some((l: Line) => l.wet && l.zone === 'Ванная')).toBe(true);
    expect(p?.lines.some((l: Line) => l.apps.some(a => a.name === 'Индукционная варочная панель'))).toBe(true);
    expect(toastText()).toContain('Группы собраны по планировке');
  });

  it('keeps the gas stove from the new project form in the draft', () => {
    render(<App />);
    const np = openNew();
    pick(np, 'Газовая');
    click(np, 'Создать и добавить фото');
    const d = dlg('Черновик по планировке');
    click(d, 'Собрать черновик');
    expect(d.querySelectorAll('.plan-row').length).toBeGreaterThan(3);
    expect(Array.from(d.querySelectorAll('.plan-row b')).some(b => /варочн|плит/i.test(b.textContent ?? ''))).toBe(false);
  });

  it('keeps the manual way: template groups and the house object without the plan window', () => {
    render(<App />);
    const np = openNew();
    pick(np, /Вручную/);
    pick(np, 'Частный дом');
    pick(np, /Частный дом ввод/);
    expect(btn(np, 'Создать проект')).toBeTruthy();
    click(np, 'Создать проект');
    expect(isOpen('Новый проект')).toBe(false);
    expect(isOpen('Черновик по планировке')).toBe(false);
    const p = stored().list.find(x => x.id === stored().cur);
    expect(p?.name).toBe('Частный дом');
    expect(p?.cfg.obj).toBe('house');
    expect(p?.lines.length).toBeGreaterThan(5);
  });

  it('offers the floor plan first in an empty project', () => {
    render(<App />);
    const np = openNew();
    pick(np, /Вручную/);
    pick(np, /Пустой проект/);
    click(np, 'Создать проект');
    click(document.querySelector('.col-list') as HTMLElement, /По фото планировки/);
    expect(isOpen('Черновик по планировке')).toBe(true);
  });
});
