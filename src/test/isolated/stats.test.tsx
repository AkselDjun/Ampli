import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../ui/statsId', () => ({ STATS_ID: 'G-TEST000000' }));

import { APP_SHEET, APP_VIEW } from '../../app/types';
import { StatsAsk } from '../../ui/StatsAsk';
import { STATS_KEY, resetStats, setStatsChoice, track, trackPage } from '../../ui/stats';

type Sent = [string, string, Record<string, unknown>?];

const frame = (): HTMLIFrameElement | null => document.querySelector('iframe[title="Статистика"]');

const openFrame = (): Sent[] => {
  const sent: Sent[] = [];
  const f = frame() as HTMLIFrameElement;
  Object.defineProperty(f, 'contentWindow', { configurable: true, value: { postMessage: (m: Sent) => sent.push(m) } });
  fireEvent.load(f);
  return sent;
};

const events = (sent: Sent[]) => sent.filter(m => m[0] === 'event');

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  resetStats();
});

afterEach(() => {
  cleanup();
  setStatsChoice('no');
  delete document.body.dataset.calc;
  window.location.hash = '';
});

describe('usage statistics', () => {
  it('loads nothing until the person agrees', () => {
    render(<StatsAsk page="groups" ask />);
    track('new_project');
    expect(frame()).toBeNull();
    const buttons = screen.getAllByRole('button');
    expect(buttons.map(b => b.textContent)).toEqual(['Отклонить', 'Разрешить']);
    expect(buttons[0].className).toBe(buttons[1].className);
  });

  it('remembers a refusal and does not ask again', () => {
    const { unmount } = render(<StatsAsk page="groups" ask />);
    fireEvent.click(screen.getByRole('button', { name: 'Отклонить' }));
    expect(localStorage.getItem(STATS_KEY)).toBe('no');
    expect(frame()).toBeNull();
    unmount();
    render(<StatsAsk page="groups" ask />);
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('waits while another window is on the screen', () => {
    render(<StatsAsk page="groups" ask={false} />);
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('sends section names without the address, the hash or the project name', () => {
    window.location.hash = '#p=v1.secret';
    document.title = 'Ampli — Квартира Иванова';
    render(<StatsAsk page="panel/meas" ask />);
    fireEvent.click(screen.getByRole('button', { name: 'Разрешить' }));
    const sent = openFrame();
    expect(sent[0][0]).toBe('config');
    expect(sent[0][2]).toMatchObject({ send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
    expect(events(sent)[0][1]).toBe('page_view');
    expect(events(sent)[0][2]).toMatchObject({ page_title: 'Щиток: meas' });
    expect(String(events(sent)[0][2]?.page_location)).toMatch(/\/panel\/meas$/);
    expect(JSON.stringify(sent)).not.toMatch(/secret|Иванова|#/);
  });

  it('counts printed documents and stage changes of the same project', () => {
    setStatsChoice('yes');
    const { rerender } = render(<StatsAsk page="groups" ask stage={{ id: 'a', n: 0 }} />);
    const sent = openFrame();
    rerender(<StatsAsk page="groups" ask stage={{ id: 'b', n: 2 }} />);
    rerender(<StatsAsk page="groups" ask stage={{ id: 'b', n: 3 }} print="gegn+a3" />);
    expect(events(sent).map(m => m[1])).toEqual(['page_view', 'print_document', 'project_stage']);
    expect(events(sent)[1][2]).toMatchObject({ kind: 'gegn+a3' });
    expect(events(sent)[2][2]).toMatchObject({ stage: 3 });
  });

  it('stops and removes its cookies when switched off', () => {
    setStatsChoice('yes');
    trackPage('groups');
    openFrame();
    document.cookie = '_ga=1; path=/';
    document.cookie = '_ga_TEST=1; path=/';
    document.cookie = 'other=1; path=/';
    act(() => setStatsChoice('no'));
    expect(frame()).toBeNull();
    expect(document.cookie).not.toContain('_ga');
    expect(document.cookie).toContain('other=1');
  });

  it('finds the statistics page from the calculator pages', () => {
    document.body.dataset.calc = 'cable';
    setStatsChoice('yes');
    trackPage('calc/cable');
    expect(frame()?.src).toBe(new URL('../stats.html', window.location.href).href);
  });

  it('survives storage that is not available', () => {
    vi.spyOn(localStorage, 'getItem').mockImplementation(() => { throw new Error('x'); });
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('x'); });
    resetStats();
    setStatsChoice('yes');
    trackPage('groups');
    expect(frame()).not.toBeNull();
  });

  it('has a readable title for every section', () => {
    setStatsChoice('yes');
    const ids = [...Object.values(APP_SHEET), ...Object.values(APP_VIEW)];
    ids.forEach(trackPage);
    const titles = events(openFrame()).map(m => String(m[2]?.page_title));
    expect(titles).toHaveLength(ids.length);
    titles.forEach(t => expect(t).toMatch(/^[А-ЯЁ]/));
  });

  it('can be switched in my data', async () => {
    const { App } = await import('../../ui/App');
    const { click, dlg } = await import('../ui/util');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /^Мои данные/ }));
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    click(dlg('Мои данные'), /\|Вид и версия/);
    fireEvent.click(screen.getByRole('radio', { name: 'Разрешена' }));
    expect(localStorage.getItem(STATS_KEY)).toBe('yes');
  });
});
