import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { AddMenu } from '../../ui/AddMenu';
import { isOpen, toastText } from './util';

const phone = () => {
  window.matchMedia = ((q: string) => ({
    matches: q === '(max-width:760px)',
    media: q,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn()
  })) as unknown as typeof window.matchMedia;
};

const rows = () => document.querySelectorAll('.rows .row').length;

describe('add menu extras', () => {
  it('opens floor heating and low voltage from the add menu', () => {
    const floor = vi.fn();
    const weak = vi.fn();
    render(<AddMenu fab onAdd={vi.fn()} onRooms={vi.fn()} onFloor={floor} onWeak={weak} />);
    fireEvent.click(screen.getByRole('button', { name: 'Добавить группу' }));
    const menu = screen.getByRole('menu', { name: 'Добавить в проект' });
    expect(within(menu).getByRole('separator')).toBeTruthy();
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Тёплый пол' }));
    expect(floor).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Добавить группу' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Слаботочка' }));
    expect(weak).toHaveBeenCalledTimes(1);
  });

  it('leaves the extras out when there is nothing to open', () => {
    render(<AddMenu onAdd={vi.fn()} onRooms={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Добавить группу' }));
    expect(screen.queryByRole('separator')).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Тёплый пол' })).toBeNull();
  });
});

describe('sample hint on the phone', () => {
  it('shows the sample note above the list instead of a toast over the work', () => {
    vi.useFakeTimers();
    phone();
    render(<App />);
    const before = rows();
    expect(before).toBeGreaterThan(0);
    act(() => { vi.advanceTimersByTime(2000); });
    expect(toastText() ?? '').not.toContain('пример');
    const note = document.querySelector('.col-list > .sample');
    expect(note).toHaveTextContent(/пример/i);
    fireEvent.click(within(note as HTMLElement).getByRole('button', { name: /Создать свой/ }));
    expect(isOpen('Новый проект')).toBe(true);
    expect(rows()).toBe(before);
  });
});
