import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { DataTable, MoneyInput } from '../../ui/kit';
import { KEY } from '../../store/storage';
import { sampleProject } from '../../core/project';
import { click, dlg, openCompare } from './util';

vi.setConfig({ testTimeout: 60000 });

const nav = () => document.querySelector('nav.tabs') as HTMLElement;
const seed = () => {
  const p = sampleProject();
  localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
};

describe('data tables', () => {
  it('wraps a table in a focusable named region with head, body and foot', () => {
    render(
      <DataTable label="Проба" className="x" head={<th>Позиция</th>} foot={<tr><td>Итого</td></tr>}>
        <tr><td className="c-t">Кабель</td></tr>
      </DataTable>
    );
    const r = screen.getByRole('region', { name: 'Проба' });
    expect(r).toHaveAttribute('tabindex', '0');
    const t = r.querySelector('table') as HTMLElement;
    expect(t.className).toBe('dt x');
    expect(t.querySelector('thead th')?.textContent).toBe('Позиция');
    expect(t.querySelector('tfoot td')?.textContent).toBe('Итого');
  });

  it('shows the currency next to a price field without reading it twice', () => {
    render(<MoneyInput aria-label="Цена: кабель" value="" onChange={() => undefined} />);
    const inp = screen.getByRole('textbox', { name: 'Цена: кабель' });
    expect(inp).toHaveAttribute('inputmode', 'decimal');
    expect(inp.nextElementSibling).toHaveAttribute('aria-hidden', 'true');
    expect(inp.nextElementSibling?.textContent).toBe('BYN');
  });

  it('keeps the norm quiet in the group table and colours only problems', () => {
    seed();
    render(<App />);
    click(nav(), /Приёмка/);
    fireEvent.click(within(dlg('Приёмка')).getByRole('tab', { name: 'Расчёт' }));
    const d = dlg('Приёмка');
    const t = within(d).getByRole('region', { name: 'Таблица групп' });
    expect(within(t).queryByRole('columnheader', { name: 'Статус' })).toBeNull();
    expect(t.querySelectorAll('.st-ok').length).toBe(0);
    expect(t.querySelectorAll('.pill.ok').length).toBe(0);
  });

  it('opens the group report with totals, rooms under names and one cable brand in the header', () => {
    seed();
    render(<App />);
    click(nav(), /Приёмка/);
    fireEvent.click(within(dlg('Приёмка')).getByRole('tab', { name: 'Расчёт' }));
    const d = dlg('Приёмка');
    const sum = d.querySelector('.rep-kpi') as HTMLElement;
    expect(Array.from(sum.querySelectorAll('.kpi-k')).map(x => x.textContent)).toEqual(['Расчётная мощность', 'Ток ввода']);
    expect(Array.from(sum.querySelectorAll('dt')).map(x => x.textContent)).toEqual(['Установленная', 'Групп']);
    expect(within(sum).getByRole('img', { name: /^Ток ввода .+ А, вводной / })).toBeInTheDocument();
    expect(sum.querySelector('.pill')?.textContent).toBe('Нарушений нет');
    const t = within(d).getByRole('region', { name: 'Таблица групп' });
    expect(t.querySelector('thead')?.textContent).toContain('Кабель ВВГнг(А)-LS');
    expect(t.querySelector('tbody .c-t .gt-z')?.textContent).toBe('Комнаты');
    expect(t.querySelector('tbody td.c-m[data-k="ВВГнг(А)-LS"]')?.textContent).toBe('3×1,5');
  });

  it('puts the note under the item name and the materials total in the table foot', () => {
    seed();
    render(<App />);
    click(nav(), /Смета/);
    const d = dlg('Смета');
    const t = within(d).getByRole('region', { name: 'Спецификация' });
    expect(t.querySelectorAll('thead th').length).toBe(4);
    expect(t.querySelector('tbody .c-t .dt-note')).toBeTruthy();
    expect(t.querySelector('tfoot')?.textContent).toContain('цены не заданы');
    fireEvent.change(t.querySelector('.price-in') as HTMLInputElement, { target: { value: '10' } });
    expect(t.querySelector('tfoot')?.textContent).toMatch(/\d+,\d{2} BYN/);
  });

  it('shows the comparison above the choices and folds what does not change', async () => {
    seed();
    render(<App />);
    await openCompare();
    const d = dlg('Сравнение вариантов');
    const res = within(d).getByRole('region', { name: 'Итог сравнения' });
    expect(res.compareDocumentPosition(within(d).getByText('Убрать из расчёта')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(res.querySelectorAll('tbody tr.diff').length).toBe(0);
    fireEvent.click(within(d).getAllByRole('checkbox')[1]);
    expect(res.querySelectorAll('tbody tr.diff').length).toBeGreaterThan(0);
    expect(within(res).getByText(/^Без изменений/).closest('details')?.open).toBe(false);
    expect(res.textContent).toMatch(/лучше|хуже/);
  });
});
