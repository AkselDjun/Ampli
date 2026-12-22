import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { dlg, isOpen, openCompare, wide, openNetwork, openProjects, netCard, netOpen } from './util';

vi.setConfig({ testTimeout: 60000 });

const body = (title: string) => dlg(title).querySelector('.sheet-body') as HTMLElement;
const nav = () => within(screen.getByRole('navigation', { name: 'Разделы' }));

describe('sheet scroll', () => {
  it('opens at the top after being scrolled and closed', () => {
    render(<App />);
    fireEvent.click(nav().getByRole('button', { name: /Смета/ }));
    body('Смета').scrollTop = 300;
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(nav().getByRole('button', { name: /Смета/ }));
    expect(body('Смета').scrollTop).toBe(0);
  });

  it('returns to the top when switching tabs', () => {
    render(<App />);
    fireEvent.click(nav().getByRole('button', { name: /Приёмка/ }));
    body('Приёмка').scrollTop = 250;
    fireEvent.click(screen.getByRole('tab', { name: 'Документы' }));
    expect(body('Приёмка').scrollTop).toBe(0);
    body('Приёмка').scrollTop = 250;
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Документы' }), { key: 'ArrowRight' });
    expect(body('Приёмка').scrollTop).toBe(0);
  });
});

describe('back arrow between sheets', () => {
  it('goes back from a nested sheet and has no arrow on the first one', () => {
    wide(true);
    render(<App />);
    openNetwork();
    expect(within(netCard()).queryByRole('button', { name: /^Назад/ })).toBeNull();
    fireEvent.click(netCard().querySelector('#nc-tp-lines .nc-go') as HTMLElement);
    expect(isOpen('Старая проводка')).toBe(true);
    expect(netOpen()).toBe(false);
    const back = within(dlg('Старая проводка')).getByRole('button', { name: 'Назад: Параметры сети' });
    fireEvent.click(back);
    expect(netOpen()).toBe(true);
    expect(isOpen('Старая проводка')).toBe(false);
    expect(within(netCard()).queryByRole('button', { name: /^Назад/ })).toBeNull();
  });

  it('keeps measurements inside the board section without a second window', () => {
    render(<App />);
    fireEvent.click(nav().getByRole('button', { name: /Щиток/ }));
    fireEvent.click(screen.getByRole('tab', { name: /^Замеры/ }));
    expect(dlg('Щиток').querySelector('.pmb-box')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ввести на щитке' })).toBeNull();
    fireEvent.click(within(dlg('Щиток')).getByRole('button', { name: 'Закрыть' }));
    expect(isOpen('Щиток')).toBe(false);
    fireEvent.click(nav().getByRole('button', { name: /Приёмка/ }));
    expect(within(dlg('Приёмка')).queryByRole('tab', { name: /^Замеры/ })).toBeNull();
    fireEvent.click(within(dlg('Приёмка')).getByRole('button', { name: /Ввести замеры|К замерам/ }));
    expect(isOpen('Щиток')).toBe(true);
    expect(isOpen('Приёмка')).toBe(false);
    expect(screen.getByRole('tab', { name: /^Замеры/ })).toHaveAttribute('aria-selected', 'true');
    expect(dlg('Щиток').querySelector('.sheet-back')).toBeNull();
  });

  it('opens compare from totals and chains projects to my data', async () => {
    render(<App />);
    await openCompare();
    expect(isOpen('Сравнение вариантов')).toBe(true);
    expect(within(dlg('Сравнение вариантов')).getByRole('button', { name: 'Назад: Смета' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    openProjects();
    fireEvent.click(screen.getByRole('button', { name: 'Файл и примеры' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /^Мои данные/ }));
    expect(within(dlg('Мои данные')).getByRole('button', { name: 'Назад: Проекты' })).toBeTruthy();
  });
});
