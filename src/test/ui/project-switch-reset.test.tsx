import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../ui/App';
import { KEY } from '../../store/storage';
import { sampleProject } from '../../core/project';
import { dlg, isOpen, wide } from './util';

vi.setConfig({ testTimeout: 60000 });

const seed = () => {
  const a = sampleProject();
  a.lines = a.lines.map((l, i) => (i === 1 || i === 4 ? { ...l, len: 95 } : l));
  const b = sampleProject();
  b.id = a.id + '-b';
  b.name = 'Второй объект';
  b.sample = false;
  b.lines = b.lines.map((l, i) => (i === 2 ? { ...l, len: 95 } : l));
  a.name = 'Первый объект';
  a.sample = false;
  localStorage.setItem(KEY, JSON.stringify({ cur: a.id, list: [a, b] }));
  return { a, b };
};

const bar = () => screen.getByRole('toolbar', { name: 'Отбор и порядок групп' });

const switchTo = (name: string) => {
  fireEvent.click(screen.getAllByRole('button', { name: /Проекты/ })[0]);
  const d = dlg('Проекты');
  const open = Array.from(d.querySelectorAll<HTMLElement>('.pjh-open')).find(x => x.textContent?.includes(name));
  if (!open) throw new Error('no project ' + name);
  fireEvent.click(open);
  if (isOpen('Проекты')) fireEvent.click(within(d.querySelector('.pjh-side') as HTMLElement).getByRole('button', { name: 'Открыть проект' }));
};

const openReport = () => fireEvent.click(within(screen.getByRole('navigation', { name: 'Разделы' })).getByRole('button', { name: /^Отчёт/ }));

const tabOf = (label: string) => {
  const t = screen.getByRole('tablist', { name: label });
  return within(t).getAllByRole('tab').find(x => x.getAttribute('aria-selected') === 'true')?.firstChild?.textContent;
};

describe('смена проекта сбрасывает состояние интерфейса', () => {
  it('отбор и порядок групп возвращаются к значениям по умолчанию', async () => {
    seed();
    const user = userEvent.setup();
    render(<App />);
    await user.click(within(bar()).getByRole('button', { name: /^Советы/ }));
    await user.click(within(bar()).getByRole('button', { name: /^Порядок групп/ }));
    await user.click(screen.getByRole('menuitem', { name: 'По току' }));
    expect(within(bar()).getByRole('button', { name: 'Порядок групп: по току' })).toBeInTheDocument();

    switchTo('Второй объект');

    expect(within(bar()).queryByRole('button', { name: /^Советы/, pressed: true })).toBeNull();
    expect(within(bar()).getByRole('button', { name: 'Порядок групп: по номеру' })).toBeInTheDocument();
  });

  it('вкладки отчёта и приёмки открываются с первой', async () => {
    wide(true);
    seed();
    render(<App />);
    openReport();
    fireEvent.click(await screen.findByRole('tab', { name: 'Смета' }));
    expect(tabOf('Разделы отчёта')).toBe('Смета');

    switchTo('Второй объект');

    openReport();
    expect(await screen.findByRole('tab', { name: 'Группы', selected: true })).toBeInTheDocument();
    expect(tabOf('Разделы отчёта')).toBe('Группы');
  });

  it('из шапки смена проекта закрывает открытый раздел', async () => {
    wide(true);
    seed();
    const user = userEvent.setup();
    render(<App />);
    openReport();
    await screen.findByRole('tab', { name: 'Смета' });
    await user.click(screen.getByRole('button', { name: /^Проект: Первый объект/ }));
    await user.click(await screen.findByRole('menuitem', { name: /Второй объект/ }));
    expect(screen.queryByRole('tablist', { name: 'Разделы отчёта' })).toBeNull();
  });
});
