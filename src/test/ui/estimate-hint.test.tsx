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
    expect(hint()?.textContent).toContain('Часть цен не задана');
    fireEvent.change(price, { target: { value: '' } });
    click(hint() as HTMLElement, 'загрузите прайс магазина');
    expect(isOpen('Где купить')).toBe(true);
  });

  it('fills empty prices and works with reference prices and keeps the electrician own price', () => {
    const p = sampleProject();
    localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
    render(<App />);
    click(document.querySelector('nav.tabs') as HTMLElement, /Отчёт/);
    const rep = dlg('Отчёт и спецификация');
    fireEvent.click(within(rep).getByRole('tab', { name: 'Смета' }));
    const price = rep.querySelector('input.price-in') as HTMLInputElement;
    fireEvent.change(price, { target: { value: '99' } });
    expect(rep.querySelector('.est-hint')?.textContent).toContain('ориентировочные цены по Минску');
    click(rep.querySelector('.est-hint') as HTMLElement, 'Подставить ориентировочные цены');
    expect(rep.querySelector('.est-hint')).toBeNull();
    expect(price.value).toBe('99');
    expect(within(rep).getByLabelText('Цена: Автомат 1P C16')).toHaveValue('6.7');
    expect(within(rep).queryByText('цены не заданы')).toBeNull();
  });
});
