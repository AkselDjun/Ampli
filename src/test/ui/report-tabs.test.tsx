import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { WorkSheet } from '../../ui/WorkSheet';
import { EstimateSheet } from '../../ui/EstimateSheet';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { defaultCfg } from '../../core/templates';
import { dlg, wide } from './util';

const nav = () => within(document.querySelector('nav.tabs') as HTMLElement);

const openWork = (tab: string) => {
  wide(true);
  render(<App />);
  fireEvent.click(nav().getByRole('button', { name: /Приёмка/ }));
  fireEvent.click(within(dlg('Приёмка')).getByRole('tab', { name: tab }));
  return dlg('Приёмка');
};

const blank = () => {
  const p = newProject({ sample: false, cfg: defaultCfg(), lines: [] }, 'Т');
  return { p, a: calcAll(p.lines, p.cfg) };
};

describe('calculation, scheme and estimate sections', () => {
  it('filters assumptions by basis in the calculation tab of acceptance', () => {
    const d = openWork('Расчёт');
    const table = within(d).getByRole('region', { name: 'Допущения и источники' });
    const all = table.querySelectorAll('tbody tr').length;
    const chip = within(d).getByRole('button', { name: /^Норма \d+$/ });
    const chips = chip.parentElement as HTMLElement;
    const n = Number(chip.textContent?.replace(/\D/g, ''));
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    const rows = within(d).getByRole('region', { name: 'Допущения и источники' }).querySelectorAll('tbody tr');
    expect(rows.length).toBe(n);
    expect(rows.length).toBeLessThan(all);
    fireEvent.click(within(chips).getByRole('button', { name: /^Все \d+$/ }));
    expect(within(d).getByRole('region', { name: 'Допущения и источники' }).querySelectorAll('tbody tr').length).toBe(all);
  });

  it('summarizes the board and lists sections of the assembly sheet', () => {
    wide(true);
    render(<App />);
    fireEvent.click(nav().getByRole('button', { name: /Щиток/ }));
    fireEvent.click(within(dlg('Щиток')).getByRole('tab', { name: 'Сборка' }));
    const d = dlg('Щиток');
    const sections = [...d.querySelectorAll('details.bv-sec > summary > span:first-child')].map(x => x.textContent);
    expect(sections).toEqual(expect.arrayContaining(['Ряды щитка', 'Шины N и PE', 'Подключение групп']));
    expect(within(d).getByText('Кабелей групп')).toBeTruthy();
  });

  it('shows the A3 sheet only on request in the scheme tab of acceptance', () => {
    const d = openWork('Схема А3');
    expect(d.querySelectorAll('svg.a3')).toHaveLength(0);
    fireEvent.click(within(d).getByRole('button', { name: 'Показать лист А3' }));
    expect(d.querySelectorAll('svg.a3').length).toBeGreaterThan(0);
  });

  it('opens the estimate as its own section from the bottom tabs', () => {
    wide(true);
    render(<App />);
    expect(nav().getAllByRole('button').map(b => b.querySelector('span')?.textContent)).toEqual(['Группы', 'Щиток', 'Смета', 'Приёмка', 'Инструменты']);
    fireEvent.click(nav().getByRole('button', { name: /Смета/ }));
    expect(within(dlg('Смета')).getByRole('region', { name: 'Итог сметы' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: /Отчёт/ })).toBeNull();
  });

  it.each([
    ['scheme', 'Добавьте группу с приборами, и здесь появится однолинейная схема щитка и лист А3 для печати.', 'лист А3', 'Печать А3 по ГОСТ'],
    ['calc', 'В проекте пока нет групп с приборами. Добавьте группу, и здесь появятся таблица групп и основания расчёта.', 'отчёт', 'Печать / PDF']
  ])('explains the %s tab of an empty project and blocks printing', (tab, text, doc, label) => {
    const { p, a } = blank();
    const r = render(<WorkSheet open onClose={() => undefined} p={p} a={a} dispatch={() => undefined} tab={tab} onPrint={() => undefined} />);
    expect(r.getByText(text)).toBeTruthy();
    expect(r.getByText('Добавьте группу с приборами, чтобы напечатать ' + doc)).toBeTruthy();
    expect((r.getByRole('button', { name: label }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('blocks printing of an empty estimate', () => {
    const onAdd = vi.fn();
    const { p, a } = blank();
    const r = render(<EstimateSheet open onClose={() => undefined} p={p} a={a} dispatch={() => undefined} onPrint={() => undefined} onShop={() => undefined} onCompare={() => undefined} onAdd={onAdd} />);
    expect(r.getByText('Смета посчитается, когда в проекте появится группа с приборами.')).toBeTruthy();
    expect(r.queryByRole('region', { name: 'Итог сметы' })).toBeNull();
    fireEvent.click(r.getByRole('button', { name: 'Добавить группу' }));
    expect(onAdd).toHaveBeenCalledOnce();
    expect((r.getByRole('button', { name: 'Печать / PDF' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
