import { currentToast } from '../../ui/toast';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { btn, change, click, dlg, isOpen, toastText, openProjects } from './util';
import { stored } from '../stored';
import type { Line, Room } from '../../core/types';

vi.setConfig({ testTimeout: 60000 });

const byLabel = (d: HTMLElement, l: string): HTMLElement => within(d).getByLabelText(l);

const pick = (d: HTMLElement, name: string | RegExp) => fireEvent.click(within(d).getByRole('radio', { name }));

const openNew = (): HTMLElement => {
  openProjects();
  click(dlg('Проекты'), 'Новый проект');
  return dlg('Новый проект');
};

const roomNames = (d: HTMLElement): string[] => Array.from(d.querySelectorAll<HTMLSelectElement | HTMLInputElement>('.plan-room :is(select, input)')).map(x => x.value);

describe('PlanSheet', () => {
  it('starts a new project from the floor plan right away: address and client stay, groups come from the draft', () => {
    render(<App />);
    const np = openNew();
    expect((within(np).getByRole('radio', { name: /По фото или описанию/ }) as HTMLInputElement).checked).toBe(true);
    change(byLabel(np, 'Адрес квартиры'), 'Минск, Притыцкого 101-45');
    change(byLabel(np, 'Заказчик'), 'Иванов И. И.');
    click(np, 'Далее');
    expect(isOpen('Новый проект')).toBe(false);
    const d = dlg('Черновик по фото или описанию');
    change(byLabel(d, 'Коротко о квартире и пожеланиях заказчика'), 'Трёшка, раздельный санузел, индукция, бойлер, тёплый пол в ванной');
    act(() => {});
    expect(d.textContent).toContain('Найдено в описании');
    expect(roomNames(d)).toEqual(['Гостиная', 'Спальня', 'Спальня', 'Кухня', 'Ванная', 'Туалет', 'Коридор']);
    click(d, 'Удалить помещение 3: Спальня 2');
    act(() => currentToast()?.run?.());
    expect(roomNames(d)).toEqual(['Гостиная', 'Спальня', 'Спальня', 'Кухня', 'Ванная', 'Туалет', 'Коридор']);
    click(d, 'Удалить помещение 3: Спальня 2');
    click(d, 'Гардеробная');
    change(byLabel(d, 'Помещение 6'), 'Балкон');
    click(d, 'Своё');
    change(byLabel(d, 'Помещение 8, название'), 'Серверная');
    expect(roomNames(d)).toEqual(['Гостиная', 'Спальня', 'Кухня', 'Ванная', 'Туалет', 'Балкон', 'Гардеробная', 'Серверная']);
    click(d, 'Собрать черновик');
    expect(d.textContent).toContain('Учтено из описания');
    expect(d.querySelectorAll('.plan-row').length).toBeGreaterThan(5);
    click(d, 'Добавить группы');
    expect(isOpen('Черновик по фото или описанию')).toBe(false);
    const p = stored().list.find(x => x.id === stored().cur);
    expect(p?.name).toBe('Минск, Притыцкого 101-45');
    expect(p?.address).toBe('Минск, Притыцкого 101-45');
    expect(p?.client).toBe('Иванов И. И.');
    expect(p?.rooms?.map((r: Room) => r.name)).toEqual(['Гостиная', 'Спальня', 'Кухня', 'Ванная', 'Туалет', 'Балкон', 'Гардеробная', 'Серверная']);
    expect(p?.lines.some((l: Line) => l.wet && l.zone === 'Ванная')).toBe(true);
    expect(p?.lines.some((l: Line) => l.apps.some(a => a.name === 'Индукционная варочная панель'))).toBe(true);
    expect(toastText()).toContain('Группы собраны: ');
  });

  it('keeps edited rooms when the description changes and takes the new list on request', () => {
    render(<App />);
    click(openNew(), 'Далее');
    const d = dlg('Черновик по фото или описанию');
    change(byLabel(d, 'Помещение 1'), '+');
    change(byLabel(d, 'Помещение 1, название'), 'Мастерская художника');
    expect(d.textContent).not.toContain('теперь другой список');
    change(byLabel(d, 'Коротко о квартире и пожеланиях заказчика'), 'двушка');
    act(() => {});
    expect(roomNames(d)).toEqual(['Мастерская художника', 'Кухня', 'Ванная', 'Коридор']);
    expect(d.textContent).toContain('теперь другой список: 5 помещений');
    click(d, 'Взять новый список');
    expect(roomNames(d)).toEqual(['Гостиная', 'Спальня', 'Кухня', 'Ванная', 'Коридор']);
    for (let i = 0; i < 5; i++) click(d, /^Удалить помещение 1:/);
    click(d, 'Собрать черновик');
    expect(d.querySelector('.foot-st')?.textContent).toBe('Добавьте фото, описание или помещение');
    expect(document.activeElement).toBe(byLabel(d, 'Коротко о квартире и пожеланиях заказчика'));
    click(d, /\|Ещё \d+$/);
    click(d, 'Гараж');
    expect(roomNames(d)).toEqual(['Гараж']);
  });

  it('keeps the gas stove from the new project form in the draft', () => {
    render(<App />);
    const np = openNew();
    pick(np, 'Газовая');
    click(np, 'Далее');
    const d = dlg('Черновик по фото или описанию');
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
    expect(isOpen('Черновик по фото или описанию')).toBe(false);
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
    click(document.querySelector('.col-list') as HTMLElement, /По фото или описанию/);
    expect(isOpen('Черновик по фото или описанию')).toBe(true);
  });
});
