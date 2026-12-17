import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../ui/App';
import { stored } from '../stored';
import { LIB_KEY } from '../../store/lib';
import { click, dlg, isOpen, wide, toastText } from './util';

vi.setConfig({ testTimeout: 60000 });

const rowsOf = () => document.querySelectorAll('.rows .row');

describe('App', () => {
  it('renders the sample project with kpis and persists to storage', () => {
    render(<App />);
    expect(rowsOf().length).toBeGreaterThan(3);
    expect(document.querySelector('.pj-net')?.textContent).toContain('кВт');
    expect(stored().order).toHaveLength(1);
    expect(screen.getByText(/Пример двухкомнатной/)).toBeInTheDocument();
  });

  it('adds a general purpose socket group with six sockets on a narrow screen', async () => {
    wide(false);
    const user = userEvent.setup();
    render(<App />);
    const n0 = rowsOf().length;
    await user.click(screen.getByRole('button', { name: 'Добавить группу' }));
    expect(screen.getByRole('menuitem', { name: 'Розетки общего пользования' }).textContent).toContain('6 шт. по 300 Вт');
    await user.click(screen.getByRole('menuitem', { name: 'Розетки общего пользования' }));
    expect(rowsOf().length).toBe(n0 + 1);
    expect(document.getElementById('app')).toHaveAttribute('data-view', 'edit');
    expect((document.querySelector('.ed-name') as HTMLInputElement).value).toBe('Розетки общего пользования');
    expect(screen.getByRole('textbox', { name: 'Розеток в группе, шт' })).toHaveValue('6');
    expect(screen.getByRole('textbox', { name: 'Нагрузка на розетку, Вт' })).toHaveValue('300');
  });

  it('adds, duplicates and deletes groups on a narrow screen', async () => {
    wide(false);
    const user = userEvent.setup();
    render(<App />);
    const n0 = rowsOf().length;
    await user.click(screen.getByRole('button', { name: 'Добавить группу' }));
    await user.click(screen.getByRole('menuitem', { name: 'Освещение' }));
    expect(rowsOf().length).toBe(n0 + 1);
    expect(document.getElementById('app')).toHaveAttribute('data-view', 'edit');
    await user.click(screen.getByRole('button', { name: 'Копировать группу' }));
    expect(rowsOf().length).toBe(n0 + 2);
    expect(document.querySelector('.ab-title')?.textContent).toMatch(/^Группа \d+$/);
    expect((document.querySelector('.ed-name') as HTMLInputElement).value).toContain('копия');
    const del = screen.getByRole('button', { name: 'Удалить группу' });
    await user.click(del);
    expect(del).toHaveTextContent('Нажмите ещё раз, чтобы удалить');
    await user.click(del);
    expect(rowsOf().length).toBe(n0 + 1);
    expect(document.getElementById('app')).toHaveAttribute('data-view', 'groups');
  });

  it('back and Готово buttons return to groups and restore scroll', () => {
    vi.useFakeTimers();
    wide(false);
    render(<App />);
    fireEvent.click(rowsOf()[0]);
    expect(document.getElementById('app')).toHaveAttribute('data-view', 'edit');
    fireEvent.click(screen.getByRole('button', { name: 'Группы, назад к списку' }));
    act(() => { vi.advanceTimersByTime(10); });
    expect(window.scrollTo).toHaveBeenCalled();
    fireEvent.click(rowsOf()[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Готово' }));
    expect(document.getElementById('app')).toHaveAttribute('data-view', 'groups');
  });

  it('on a wide screen selecting does not switch view and deleting stays', async () => {
    wide(true);
    const user = userEvent.setup();
    render(<App />);
    await user.click(rowsOf()[1]);
    expect(document.getElementById('app')).toHaveAttribute('data-view', 'groups');
    const del = screen.getByRole('button', { name: 'Удалить группу' });
    await user.click(del);
    await user.click(del);
    expect(document.getElementById('app')).toHaveAttribute('data-view', 'groups');
  });

  it('mobile tabs switch views', async () => {
    const user = userEvent.setup();
    render(<App />);
    const nav = screen.getByRole('navigation', { name: 'Разделы' });
    expect(within(nav).getAllByRole('button').map(b => b.querySelector('span')?.textContent)).toEqual(['Группы', 'Щиток', 'Приёмка', 'Отчёт', 'Инструменты']);
    await user.click(within(nav).getByRole('button', { name: /Щиток/ }));
    expect(within(nav).getByRole('button', { name: /Щиток/ })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('tab', { name: 'Состав' })).toHaveAttribute('aria-selected', 'true');
    expect(window.location.hash).toMatch(/^#panel/);
    await user.click(within(nav).getByRole('button', { name: /Группы/ }));
    expect(within(nav).getByRole('button', { name: /Группы/ })).toHaveAttribute('aria-current', 'page');
    expect(document.getElementById('app')).toHaveAttribute('data-view', 'groups');
  });

  it('has no undo and redo buttons and ignores Ctrl+Z', async () => {
    wide(true);
    const user = userEvent.setup();
    render(<App />);
    const n0 = rowsOf().length;
    expect(screen.queryByRole('group', { name: 'История изменений' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Отменить' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Вернуть' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Добавить группу' }));
    await user.click(screen.getByRole('menuitem', { name: 'Розетки' }));
    expect(rowsOf().length).toBe(n0 + 1);
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
    fireEvent.keyDown(document.body, { key: 'z', metaKey: true, shiftKey: true });
    expect(rowsOf().length).toBe(n0 + 1);
  });

  it('start from scratch clears the sample and shows empty state', async () => {
    const user = userEvent.setup();
    render(<App />);
    const b = screen.getByRole('button', { name: 'Начать с нуля' });
    await user.click(b);
    await user.click(screen.getByRole('button', { name: 'Нажмите ещё раз' }));
    expect(screen.queryByText(/Пример двухкомнатной/)).toBeNull();
    expect(rowsOf().length).toBe(0);
    expect(screen.getByRole('heading', { name: 'С чего начать' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /на примере/ }));
    expect(rowsOf().length).toBe(14);
    expect(screen.getByText('Загружен пример')).toBeInTheDocument();
  });

  it('opens and closes all sheets from the bar and tabs', () => {
    render(<App />);
    const bar = document.querySelector('.ab-main') as HTMLElement;
    const nav = document.querySelector('nav.tabs') as HTMLElement;
    click(document.querySelector('.appbar') as HTMLElement, 'Параметры сети');
    expect(isOpen('Параметры сети')).toBe(true);
    void bar;
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(isOpen('Параметры сети')).toBe(false);
    click(document.querySelector('.appbar') as HTMLElement, 'Проекты');
    expect(isOpen('Проекты')).toBe(true);
    click(dlg('Проекты'), 'Файл и примеры'); click(dlg('Проекты'), /\|Мои данные/);
    expect(isOpen('Мои данные')).toBe(true);
    click(dlg('Мои данные'), 'Закрыть');
    click(document.querySelector('.col-list') as HTMLElement, 'Добавить группу');
    click(document.querySelector('.col-list') as HTMLElement, 'Из комнат');
    expect(isOpen('Комнаты')).toBe(true);
    fireEvent.click(dlg('Комнаты').parentElement as HTMLElement);
    expect(isOpen('Комнаты')).toBe(false);
    click(nav, /Приёмка/);
    expect(isOpen('Приёмка')).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    click(nav, /Отчёт/);
    expect(isOpen('Отчёт и спецификация')).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    click(document.querySelector('.appbar') as HTMLElement, 'Параметры сети');
    expect(isOpen('Параметры сети')).toBe(true);
  });

  it('prints in each mode with a delayed window.print and restores the title', () => {
    vi.useFakeTimers();
    document.title = 'orig';
    render(<App />);
    const nav = screen.getByRole('navigation', { name: 'Разделы' });
    fireEvent.click(within(nav).getByRole('button', { name: /Отчёт/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Печать / PDF' }));
    expect(document.title).toContain('Ampli');
    act(() => { vi.advanceTimersByTime(60); });
    expect(window.print).toHaveBeenCalledTimes(1);
    expect(document.title).toBe('orig');
    fireEvent.click(within(nav).getByRole('button', { name: /Приёмка/ }));
    fireEvent.click(screen.getByRole('tab', { name: 'Документы' }));
    fireEvent.click(screen.getByRole('button', { name: 'Печать протокола' }));
    expect(document.querySelector('.printdoc h1')?.textContent).toBe('Протокол замеров');
    fireEvent.click(screen.getByRole('button', { name: 'Наклейки щитка' }));
    expect(document.querySelector('.printdoc h1')?.textContent).toBe('Наклейки для щитка');
    fireEvent.click(screen.getByRole('button', { name: 'Бирки кабелей' }));
    expect(document.querySelector('.printdoc h1')?.textContent).toBe('Бирки кабелей');
    act(() => { vi.advanceTimersByTime(60); });
    expect(window.print).toHaveBeenCalledTimes(4);
  });

  it('survives window.print throwing and an unnamed project title', () => {
    vi.useFakeTimers();
    (window.print as ReturnType<typeof vi.fn>).mockImplementation(() => { throw new Error('x'); });
    render(<App />);
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Разделы' })).getByRole('button', { name: /Отчёт/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Печать / PDF' }));
    expect(() => act(() => { vi.advanceTimersByTime(60); })).not.toThrow();
  });

  it('switching project resets the view', () => {
    render(<App />);
    click(document.querySelector('.appbar') as HTMLElement, 'Проекты');
    const d = dlg('Проекты');
    click(d, '+ Новый проект');
    const np = dlg('Новый проект');
    fireEvent.click(within(np).getByRole('radio', { name: /Вручную/ }));
    fireEvent.click(within(np).getByRole('radio', { name: /Студия/ }));
    click(np, 'Создать проект');
    expect(document.getElementById('app')).toHaveAttribute('data-view', 'groups');
    expect(toastText()).toContain('Создан проект');
  });

  it('creates a project with the defaults from My data', () => {
    localStorage.setItem(LIB_KEY, JSON.stringify({ defs: { prot: 'rcbo', grpCable: 'nym', method: 'open' } }));
    render(<App />);
    click(document.querySelector('.appbar') as HTMLElement, 'Проекты');
    click(dlg('Проекты'), '+ Новый проект');
    const np = dlg('Новый проект');
    fireEvent.click(within(np).getByRole('radio', { name: /Вручную/ }));
    fireEvent.click(within(np).getByRole('radio', { name: /Студия/ }));
    click(np, 'Создать проект');
    const st = stored();
    const p = st.list.find((x: { id: string }) => x.id === st.cur);
    expect(p.cfg).toMatchObject({ prot: 'rcbo', grpCable: 'nym', method: 'open' });
  });

  it('balance button on three phases', () => {
    wide(true);
    render(<App />);
    click(document.querySelector('.appbar') as HTMLElement, 'Параметры сети');
    fireEvent.click(dlg('Параметры сети').querySelector('input[name="sup"][value="3"]') as HTMLElement);
    fireEvent.keyDown(document, { key: 'Escape' });
    const fold = document.querySelector('.c-phase .fold-h') as HTMLElement;
    if (fold.getAttribute('aria-expanded') !== 'true') fireEvent.click(fold);
    click(document, 'Выровнять');
    expect(screen.getByText('Нагрузка по фазам')).toBeInTheDocument();
  });
});
