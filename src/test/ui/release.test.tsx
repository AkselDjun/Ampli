import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from '../../ui/App';
import { CHANGELOG_URL, SEEN_KEY, WHATS_NEW, updateNote, updatedFrom } from '../../ui/release';
import { APP_VERSION } from '../../core/version';
import { click, dlg, toastText } from './util';
import { currentToast } from '../../ui/toast';

vi.setConfig({ testTimeout: 60000 });

afterEach(() => vi.restoreAllMocks());

describe('release notice', () => {
  it('says nothing on the first visit and reports an update once', () => {
    localStorage.removeItem(SEEN_KEY);
    expect(updatedFrom()).toBeNull();
    expect(localStorage.getItem(SEEN_KEY)).toBe(APP_VERSION);
    expect(updatedFrom()).toBeNull();
    localStorage.setItem(SEEN_KEY, '1.9.0');
    expect(updatedFrom()).toBe('1.9.0');
    expect(updatedFrom()).toBeNull();
  });

  it('names what changed only for a version that has notes', () => {
    expect(updateNote('9.9.9')).toBe('Ampli обновлён до версии 9.9.9');
    const [v, news] = Object.entries(WHATS_NEW)[0];
    expect(updateNote(v)).toBe('Ampli обновлён до версии ' + v + '. Новое: ' + news);
    expect(Object.values(WHATS_NEW).join(' ')).not.toContain('Мои данные, Оформление');
  });

  it('survives blocked storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(updatedFrom()).toBeNull();
  });

  it('shows the update toast and the version with release notes in my data', () => {
    localStorage.setItem(SEEN_KEY, '1.9.0');
    render(<App />);
    expect(toastText()).toContain(updateNote(APP_VERSION));
    expect(currentToast()?.label).toBe('Что нового');
    click(document.querySelector('.appbar') as HTMLElement, 'Проекты');
    click(dlg('Проекты'), 'Файл и примеры'); click(dlg('Проекты'), /\|Мои данные/);
    expect(dlg('Мои данные').textContent).toContain('версия ' + APP_VERSION);
    click(dlg('Мои данные'), /\|Тема и версия/);
    expect(dlg('Мои данные').textContent).toContain('Ampli ' + APP_VERSION);
    expect(screen.getByRole('link', { name: 'Что нового' })).toHaveAttribute('href', CHANGELOG_URL);
  });
});
