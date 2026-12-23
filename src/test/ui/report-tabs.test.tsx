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
  it('folds assumptions by basis in the calculation tab of acceptance', () => {
    const d = openWork('Расчёт');
    const total = Number(within(d).getByRole('heading', { name: /^Допущения и источники/ }).querySelector('.sec-n')?.textContent);
    const folds = [...d.querySelectorAll<HTMLDetailsElement>('.rep-bases > details')];
    expect(folds.length).toBeGreaterThan(2);
    expect(folds.every(f => !f.open)).toBe(true);
    const rows = folds.map(f => f.querySelectorAll('tbody tr').length);
    expect(rows).toEqual(folds.map(f => Number(f.querySelector('.sec-n')?.textContent)));
    expect(rows.reduce((x, y) => x + y, 0)).toBe(total);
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
    ['scheme', 'Добавьте группу с приборами, и здесь появится однолинейная схема щитка и лист А3 для печати.', 'Печать А3 по ГОСТ'],
    ['calc', 'В проекте пока нет групп с приборами. Добавьте группу, и здесь появятся таблица групп и основания расчёта.', 'Печать / PDF']
  ])('explains the %s tab of an empty project and blocks printing', (tab, text, label) => {
    const onAdd = vi.fn();
    const { p, a } = blank();
    const r = render(<WorkSheet open onClose={() => undefined} p={p} a={a} dispatch={() => undefined} tab={tab} onAdd={onAdd} onPrint={() => undefined} />);
    expect(r.getByText(text)).toBeTruthy();
    fireEvent.click(r.getByRole('button', { name: 'Добавить группу' }));
    expect(onAdd).toHaveBeenCalledOnce();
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
