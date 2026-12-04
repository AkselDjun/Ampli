import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { dlg, wide } from './util';

const open = (tab: string) => {
  wide(true);
  render(<App />);
  fireEvent.click(screen.getAllByRole('button', { name: /Отчёт/ })[0]);
  fireEvent.click(within(dlg('Отчёт и спецификация')).getByRole('tab', { name: tab }));
  return dlg('Отчёт и спецификация');
};

describe('report tabs', () => {
  it('filters assumptions by basis', () => {
    const d = open('Основания');
    const table = within(d).getByRole('region', { name: 'Допущения и источники' });
    const all = table.querySelectorAll('tbody tr').length;
    const chip = within(d).getByRole('button', { name: /^Норма \d+$/ });
    const n = Number(chip.textContent?.replace(/\D/g, ''));
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    const rows = within(d).getByRole('region', { name: 'Допущения и источники' }).querySelectorAll('tbody tr');
    expect(rows.length).toBe(n);
    expect(rows.length).toBeLessThan(all);
    fireEvent.click(within(d).getByRole('button', { name: /^Все \d+$/ }));
    expect(within(d).getByRole('region', { name: 'Допущения и источники' }).querySelectorAll('tbody tr').length).toBe(all);
  });

  it('summarizes the board and lists sections of the assembly sheet', () => {
    const d = open('Сборка');
    const nav = within(d).getByRole('navigation', { name: 'Разделы листа сборки' });
    expect(within(nav).getAllByRole('button').map(b => b.textContent)).toEqual(expect.arrayContaining(['Монтажная схема', 'Шины N и PE', 'Подключение групп']));
    expect(within(d).getByText('Состав щитка')).toBeTruthy();
  });

  it('shows the A3 sheet only on request', () => {
    const d = open('Схема');
    expect(d.querySelectorAll('svg.a3')).toHaveLength(0);
    fireEvent.click(within(d).getByRole('button', { name: 'Показать лист А3' }));
    expect(d.querySelectorAll('svg.a3').length).toBeGreaterThan(0);
  });
});
