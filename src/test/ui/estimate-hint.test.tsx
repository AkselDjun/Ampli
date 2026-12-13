import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { KEY } from '../../store/storage';
import { sampleProject } from '../../core/project';
import { click, dlg, isOpen } from './util';

vi.setConfig({ testTimeout: 60000 });

afterEach(() => localStorage.clear());

describe('estimate without prices', () => {
  it('explains the empty total and leads to the price lists until a price is entered', () => {
    const p = sampleProject();
    localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
    render(<App />);
    click(document.querySelector('nav.tabs') as HTMLElement, /Отчёт/);
    const rep = dlg('Отчёт и спецификация');
    fireEvent.click(within(rep).getByRole('tab', { name: 'Смета' }));
    const hint = () => rep.querySelector('.est-hint');
    expect(hint()?.textContent).toContain('Цены пока не заданы');
    const price = rep.querySelector('input.price-in') as HTMLInputElement;
    fireEvent.change(price, { target: { value: '12' } });
    expect(hint()).toBeNull();
    fireEvent.change(price, { target: { value: '' } });
    click(hint() as HTMLElement, 'загрузите прайс магазина');
    expect(isOpen('Где купить')).toBe(true);
  });

  it('counts empty prices by reference prices of the project region and keeps the electrician own price', () => {
    const p = { ...sampleProject(), address: 'аг. Ратомка, ул. Садовая, 3' };
    localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
    render(<App />);
    click(document.querySelector('nav.tabs') as HTMLElement, /Отчёт/);
    const rep = dlg('Отчёт и спецификация');
    fireEvent.click(within(rep).getByRole('tab', { name: 'Смета' }));
    const price = rep.querySelector('input.price-in') as HTMLInputElement;
    fireEvent.change(price, { target: { value: '99' } });
    const where = within(rep).getByRole('combobox', { name: /Объект/ }) as HTMLSelectElement;
    expect(where.value).toBe('village');
    expect(where.closest('label')?.textContent).toContain('по адресу');
    fireEvent.click(within(rep).getByRole('checkbox', { name: 'Ориентировочные цены для пустых полей' }));
    expect(price.value).toBe('99');
    const c16 = within(rep).getByLabelText('Цена: Автомат 1P C16') as HTMLInputElement;
    expect(c16.value).toBe('');
    expect(c16.placeholder).toBe('6,7');
    expect(within(rep).queryByText('цены не заданы')).toBeNull();
    const panel = within(rep).getByLabelText('Цена: Сборка щитка') as HTMLInputElement;
    const village = panel.placeholder;
    fireEvent.change(where, { target: { value: 'minsk' } });
    expect(panel.placeholder).not.toBe(village);
    expect(village).toBe('8,5');
    expect(panel.placeholder).toBe('12');
    fireEvent.click(within(rep).getByRole('checkbox', { name: 'Ориентировочные цены для пустых полей' }));
    expect(c16.placeholder).toBe('');
  });
});
