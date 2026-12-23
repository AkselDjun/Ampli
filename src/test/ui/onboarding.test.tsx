import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../ui/App';
import { Onboarding } from '../../ui/Onboarding';
import { ACCOUNT_ON } from '../../ui/account';
import { ONBOARDING_FRESH_KEY, ONBOARDING_KEY, ONBOARDING_REVISION } from '../../features/onboarding/storage';
import { TOUR_MODE, TOUR_SCENE, factsFor, stepsFor } from '../../features/onboarding/model';
import { ONBOARDING_STEPS } from '../../features/onboarding/steps';
import type { TourScene } from '../../features/onboarding/model';
import { KEY } from '../../store/storage';
import { sampleProject } from '../../core/project';
import { shareUrl } from '../../core/share';
import { toastText } from './util';

const TOTAL = ONBOARDING_STEPS.length;
const LAST = ONBOARDING_STEPS[TOTAL - 1].title;
const FRESH = stepsFor(ONBOARDING_STEPS, TOUR_MODE.FRESH, ACCOUNT_ON);
const START = 'Добро пожаловать в Ampli';
const tour = (): HTMLElement => {
  const el = document.querySelector<HTMLElement>('.tour [role="dialog"]');
  if (!el) throw new Error('tour is closed');
  return el;
};
const title = () => tour().querySelector('h2')?.textContent;
const key = (k: string) => fireEvent.keyDown(tour(), { key: k });
const firstRun = () => localStorage.removeItem(ONBOARDING_KEY);
const tools = () => screen.getByRole('button', { name: /^Инструменты\s*Ещё$/ });

const start = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(within(await screen.findByRole('dialog', { name: START })).getByRole('button', { name: 'Как устроен Ampli · 1 мин' }));
  expect(title()).toBe(ONBOARDING_STEPS[0].title);
};

describe('first-run onboarding in the app', () => {
  it.each([
    [/^Новая квартира/, 'Квартира'],
    [/^Новый дом/, 'Частный дом']
  ])('starts with a choice and opens the new project window: %s', async (button, object) => {
    firstRun();
    const user = userEvent.setup();
    render(<App />);
    const hello = await screen.findByRole('dialog', { name: START });
    expect(hello).toHaveAttribute('aria-modal', 'true');
    expect(hello).toHaveAccessibleDescription(/по нормам РБ/);
    expect(within(hello).getByRole('button', { name: /^Новая квартира/ })).toHaveFocus();
    expect(document.documentElement.style.overflow).toBe('hidden');
    await user.click(within(hello).getByRole('button', { name: button }));
    const np = await screen.findByRole('dialog', { name: 'Новый проект' });
    await waitFor(() => expect(within(np).getByRole('radio', { name: object })).toBeChecked());
    expect(localStorage.getItem(ONBOARDING_KEY)).toBe('done');
  });

  it('leaves the example open when asked to look at it', async () => {
    firstRun();
    const user = userEvent.setup();
    render(<App />);
    await user.click(within(await screen.findByRole('dialog', { name: START })).getByRole('button', { name: /^Посмотреть пример/ }));
    expect(document.querySelector('.tour')).toBeNull();
    expect(document.querySelector('.sheet:not([hidden])')).toBeNull();
    expect(document.querySelector('.pj-name')).toHaveTextContent('Пример: двухкомнатная квартира');
  });

  it('shows every section with its tab and ends in the new project window', async () => {
    firstRun();
    const user = userEvent.setup();
    render(<App />);
    await start(user);
    for (let i = 0; i < TOTAL; i++) {
      const s = ONBOARDING_STEPS[i];
      expect(title()).toBe(s.title);
      expect(tour()).toHaveAccessibleDescription(s.text);
      expect(tour()).toHaveTextContent((i + 1) + ' из ' + TOTAL);
      expect(screen.getByRole('progressbar', { name: 'Прогресс обучения' })).toHaveAttribute('aria-valuenow', String(i + 1));
      expect(tour().querySelector('[aria-live="polite"]')).toHaveTextContent('Шаг ' + (i + 1) + ' из ' + TOTAL + ': ' + s.title);
      for (const f of factsFor(s, TOUR_MODE.FULL, ACCOUNT_ON)) expect(tour()).toHaveTextContent(f.name + f.text);
      expect(document.querySelectorAll(s.target), s.id).toHaveLength(1);
      if (s.scene === TOUR_SCENE.HOME) expect(document.querySelector('.sheet:not([hidden])')).toBeNull();
      else await waitFor(() => expect(document.querySelector(`[data-tour-view="${s.scene}"]`)).toBeVisible());
      if (s.scene === TOUR_SCENE.PANEL) await waitFor(() => expect(screen.getByRole('tab', { name: 'Состав' })).toHaveAttribute('aria-selected', 'true'));
      const go = within(tour()).getByRole('button', { name: i === TOTAL - 1 ? 'Создать проект' : 'Далее' });
      expect(go).toHaveFocus();
      await user.click(go);
    }
    expect(document.querySelector('.tour')).toBeNull();
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Новый проект' })).toBeVisible());
    expect(localStorage.getItem(ONBOARDING_KEY)).toBe('done');
  });

  it('works from the keyboard and returns focus to the menu', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(tools());
    await user.click(screen.getByRole('menuitem', { name: 'Обучение' }));
    await waitFor(() => expect(title()).toBe(ONBOARDING_STEPS[0].title));
    await user.keyboard('{ArrowLeft}');
    expect(title()).toBe(ONBOARDING_STEPS[0].title);
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(title()).toBe(ONBOARDING_STEPS[2].title);
    await user.click(within(tour()).getByRole('button', { name: 'Назад' }));
    expect(title()).toBe(ONBOARDING_STEPS[1].title);
    await user.keyboard('{Escape}');
    expect(document.querySelector('.tour')).toBeNull();
    expect(document.querySelector('.sheet:not([hidden])')).toBeNull();
    expect(document.documentElement.style.overflow).toBe('');
    expect(tools()).toHaveFocus();
  });

  it('keeps focus inside the tour', async () => {
    firstRun();
    const user = userEvent.setup();
    render(<App />);
    await start(user);
    const buttons = within(tour()).getAllByRole('button');
    const last = buttons[buttons.length - 1];
    expect(last).toHaveFocus();
    await user.tab();
    expect(buttons[0]).toHaveFocus();
    await user.tab({ shift: true });
    expect(last).toHaveFocus();
    act(() => tools().focus());
    expect(last).toHaveFocus();
  });

  it.each(['Пропустить', 'Закрыть обучение'])('closes for good with «%s»', async name => {
    firstRun();
    const user = userEvent.setup();
    render(<App />);
    await start(user);
    await user.click(within(tour()).getByRole('button', { name }));
    expect(document.querySelector('.tour')).toBeNull();
    expect(localStorage.getItem(ONBOARDING_KEY)).toBe('done');
  });

  it('does not interrupt a returning user with stored projects', () => {
    firstRun();
    const p = sampleProject();
    localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
    render(<App />);
    expect(document.querySelector('.tour')).toBeNull();
  });

  it('does not interrupt someone who opened a shared project link', () => {
    firstRun();
    window.location.hash = new URL(shareUrl(sampleProject(), 'https://ampli.test/')).hash;
    render(<App />);
    expect(document.querySelector('.tour')).toBeNull();
    window.history.replaceState(null, '', window.location.pathname);
  });

  it('does not show the tour again after it was finished', () => {
    render(<App />);
    expect(document.querySelector('.tour')).toBeNull();
  });
});

describe('onboarding component', () => {
  const mount = (own = false) => {
    const onScene = vi.fn<(s: TourScene) => void>();
    const onClose = vi.fn();
    const onFinish = vi.fn();
    render(<Onboarding own={own} onScene={onScene} onClose={onClose} onFinish={onFinish} />);
    return { onScene, onClose, onFinish };
  };
  const toLast = () => { for (let i = 0; i <= TOTAL; i++) key('ArrowRight'); };

  it('asks the app to show the right scene for each step', () => {
    const { onScene } = mount();
    for (const s of ONBOARDING_STEPS) {
      expect(onScene).toHaveBeenLastCalledWith(s.scene);
      key('ArrowRight');
    }
  });

  it('offers a new project in the example and only closes in an own project', () => {
    const { onClose, onFinish } = mount();
    toLast();
    expect(title()).toBe(LAST);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Создать проект' }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(onFinish).toHaveBeenCalledWith('create');
  });

  it('ends with «Готово» in an own project', () => {
    const { onFinish } = mount(true);
    toLast();
    expect(screen.queryByRole('button', { name: 'Создать проект' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Готово' }));
    expect(onFinish).toHaveBeenCalledWith('stay');
  });

  it('pages with horizontal swipes on touch screens', () => {
    mount();
    const swipe = (from: number, to: number) => {
      fireEvent.touchStart(tour(), { touches: [{ clientX: from, clientY: 300 }] });
      fireEvent.touchEnd(tour(), { changedTouches: [{ clientX: to, clientY: 300 }] });
    };
    swipe(300, 120);
    expect(title()).toBe(ONBOARDING_STEPS[1].title);
    swipe(300, 280);
    expect(title()).toBe(ONBOARDING_STEPS[1].title);
    swipe(100, 300);
    expect(title()).toBe(ONBOARDING_STEPS[0].title);
  });

  it('highlights the tab and points the card at it', async () => {
    const host = document.createElement('div');
    host.className = 'tabs';
    host.innerHTML = '<button data-tour="groups"></button>';
    document.body.appendChild(host);
    Object.defineProperty(window, 'innerWidth', { value: 1366, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 860, configurable: true });
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this === host.firstChild ? new DOMRect(500, 6, 100, 48) : new DOMRect(0, 0, 0, 0);
    });
    mount();
    const spot = await waitFor(() => {
      const el = document.querySelector<HTMLElement>('.tour-spot');
      if (!el) throw new Error('no spot');
      return el;
    });
    expect([spot.style.left, spot.style.top, spot.style.width]).toEqual(['498px', '4px', '104px']);
    expect(spot).toHaveAttribute('aria-hidden', 'true');
    expect(document.querySelector('.tour')).toHaveAttribute('data-place', 'bottom');
    key('ArrowRight');
    await waitFor(() => expect(document.querySelector('.tour-spot')).toBeNull());
    expect(document.querySelector('.tour')).toHaveAttribute('data-place', 'center');
    rect.mockRestore();
    host.remove();
  });
});

describe('what is new for those who already know Ampli', () => {
  const marked = () => screen.getByRole('button', { name: /^Инструменты.*, есть новое$/ });
  const openFresh = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(marked());
    const item = screen.getByRole('menuitem', { name: /^Что нового/ });
    expect(item.textContent).toMatch(/Подщитки.*поиск неисправности/);
    await user.click(item);
  };
  const veteran = () => {
    localStorage.setItem(ONBOARDING_KEY, 'done');
    localStorage.removeItem(ONBOARDING_FRESH_KEY);
  };

  it('shows only the news once', async () => {
    veteran();
    const user = userEvent.setup();
    render(<App />);
    expect(document.querySelector('.tour')).toBeNull();
    expect(toastText() ?? '').not.toContain('новое');
    expect(marked().querySelector('.ab-dot')).not.toBeNull();
    await openFresh(user);
    expect(localStorage.getItem(ONBOARDING_FRESH_KEY)).toBe(ONBOARDING_REVISION);
    for (let i = 0; i < FRESH.length; i++) {
      const s = FRESH[i];
      await waitFor(() => expect(title()).toBe(s.title));
      expect(tour()).toHaveTextContent('Новое');
      expect(tour()).toHaveTextContent((i + 1) + ' из ' + FRESH.length);
      expect(tour()).not.toHaveTextContent(s.text);
      expect(tour().querySelectorAll('dt')).toHaveLength(factsFor(s, TOUR_MODE.FRESH, ACCOUNT_ON).length);
      await user.click(within(tour()).getByRole('button', { name: i === FRESH.length - 1 ? 'Готово' : 'Далее' }));
    }
    expect(document.querySelector('.tour')).toBeNull();
    expect(tools().querySelector('.ab-dot')).toBeNull();
    await user.click(tools());
    expect(screen.queryByRole('menuitem', { name: /^Что нового/ })).toBeNull();
  });

  it('stays quiet for new users, after the offer and for shared links', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const quiet = () => {
      const { unmount } = render(<App />);
      act(() => { vi.advanceTimersByTime(2000); });
      expect(document.querySelector('.ab-dot')).toBeNull();
      unmount();
    };
    try {
      firstRun();
      localStorage.removeItem(ONBOARDING_FRESH_KEY);
      quiet();
      veteran();
      localStorage.setItem(ONBOARDING_FRESH_KEY, ONBOARDING_REVISION);
      quiet();
      veteran();
      window.location.hash = new URL(shareUrl(sampleProject(), 'https://ampli.test/')).hash;
      quiet();
      expect(localStorage.getItem(ONBOARDING_FRESH_KEY)).toBeNull();
    } finally {
      window.history.replaceState(null, '', window.location.pathname);
      vi.useRealTimers();
    }
  });
});
