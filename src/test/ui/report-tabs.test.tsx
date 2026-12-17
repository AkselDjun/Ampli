import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { ReportSheet } from '../../ui/report/ReportSheet';
import { REPORT_TABS } from '../../ui/report/tabs';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { defaultCfg } from '../../core/templates';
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
    wide(true);
    render(<App />);
    fireEvent.click(within(document.querySelector('nav.tabs') as HTMLElement).getByRole('button', { name: /Щиток/ }));
    fireEvent.click(within(dlg('Щиток')).getByRole('tab', { name: 'Сборка' }));
    const d = dlg('Щиток');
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

  it.each(REPORT_TABS.map(t => [t.id, t]))('explains the %s tab of an empty project and blocks printing', (_id, t) => {
    const p = newProject({ sample: false, cfg: defaultCfg(), lines: [] }, 'Т');
    const r = render(<ReportSheet open onClose={() => undefined} p={p} a={calcAll(p.lines, p.cfg)} dispatch={() => undefined} tab={t.id} onPrint={() => undefined} onShop={() => undefined} />);
    if (t.empty) expect(r.getByText(t.empty)).toBeTruthy();
    expect(r.getByText('Добавьте группу с приборами, чтобы напечатать ' + t.print.doc)).toBeTruthy();
    expect((r.getByRole('button', { name: t.print.label }) as HTMLButtonElement).disabled).toBe(true);
  });
});
