import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../ui/App';
import { Onboarding } from '../../ui/Onboarding';
import { ACCOUNT_ON } from '../../ui/account';
import { ONBOARDING_FRESH_KEY, ONBOARDING_KEY, ONBOARDING_REVISION } from '../../features/onboarding/storage';
import { TOUR_MODE, factsFor, newsFor } from '../../features/onboarding/model';
import { NEWS } from '../../features/onboarding/news';
import { TASKS } from '../../features/onboarding/tasks';
import type { TourScene } from '../../features/onboarding/model';
import { KEY } from '../../store/storage';
import { newProject, sampleProject } from '../../core/project';
import { sample } from '../../core/templates';
import { shareUrl } from '../../core/share';
import { stored } from '../stored';
import { toastText } from './util';

const FRESH = newsFor(NEWS, ACCOUNT_ON);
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

type User = ReturnType<typeof userEvent.setup>;
const menu = async (user: User) => {
  await user.click(within(await screen.findByRole('dialog', { name: START })).getByRole('button', { name: 'Показать, куда нажимать' }));
  expect(title()).toBe('Что показать?');
};
const task = (user: User, name: string) => user.click(within(tour()).getByRole('button', { name: new RegExp(name) }));
const next = (user: User) => user.click(within(tour()).getByRole('button', { name: /^(Дальше|Готово)$/ }));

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

  it('leads through every task with «Дальше» and leaves the projects as they were', async () => {
    firstRun();
    const user = userEvent.setup();
    const print = vi.fn();
    vi.stubGlobal('print', print);
    render(<App />);
    await menu(user);
    for (const t of TASKS) {
      await task(user, t.title);
      expect(document.querySelector('.pj-name')).toHaveTextContent('Учебный пример');
      for (let i = 0; i < t.steps.length; i++) {
        await waitFor(() => expect(title()).toBe(t.steps[i].title));
        expect(tour()).toHaveAccessibleDescription(t.steps[i].text);
        expect(tour()).toHaveTextContent((i + 1) + ' из ' + t.steps.length);
        await waitFor(() => expect(document.querySelector(t.steps[i].target), t.id + ' ' + (i + 1)).not.toBeNull());
        await next(user);
        if (t.id === 'group' && i === 2) await waitFor(() => expect(document.querySelectorAll('#editor .app:not(.app-h)')).toHaveLength(1));
      }
      await waitFor(() => expect(title()).toMatch(/^(Готово\. Что дальше\?|Все задачи пройдены)$/));
      expect(within(tour()).getByRole('button', { name: new RegExp(t.title) })).toHaveTextContent('Пройдено');
    }
    expect(print).not.toHaveBeenCalled();
    await user.click(within(tour()).getByRole('button', { name: 'Создать свой проект' }));
    expect(document.querySelector('.tour')).toBeNull();
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Новый проект' })).toBeVisible());
    expect(document.querySelector('.pj-name')).toHaveTextContent('Пример: двухкомнатная квартира');
    expect(localStorage.getItem(ONBOARDING_KEY)).toBe('done');
    vi.unstubAllGlobals();
  }, 60000);

  it('moves on when the highlighted button itself is pressed and ignores the rest', async () => {
    firstRun();
    const user = userEvent.setup();
    render(<App />);
    await menu(user);
    await task(user, 'Посчитать группу');
    await user.click(document.querySelector('.tabs [data-tour="panel"]') as HTMLElement);
    expect(document.querySelector('.sheet:not([hidden])')).toBeNull();
    expect(title()).toBe(TASKS[0].steps[0].title);
    await user.click(document.querySelector('.add-b,.fab-b') as HTMLElement);
    await waitFor(() => expect(title()).toBe('Выберите «Розетки»'));
    await user.click(screen.getByRole('menuitem', { name: /^Освещение / }));
    expect(title()).toBe('Выберите «Розетки»');
    await user.click(screen.getByRole('menuitem', { name: /^Розетки (?!общего)/ }));
    await waitFor(() => expect(title()).toMatch(/^Впишите «телевизор»/));
    await user.type(await screen.findByLabelText('Найти прибор'), 'телев');
    await waitFor(() => expect(document.querySelector('#editor .found button')).not.toBeNull());
    await user.click(document.querySelector('#editor .found button') as HTMLElement);
    await waitFor(() => expect(title()).toBe('Откройте «Линия и аппарат»'));
  });

  it('keeps training out of the stored projects', async () => {
    const own = { ...newProject(sample(), 'Мой объект'), sample: false };
    localStorage.setItem(KEY, JSON.stringify({ cur: own.id, list: [own] }));
    const user = userEvent.setup();
    render(<App />);
    await user.click(tools());
    await user.click(screen.getByRole('menuitem', { name: 'Обучение' }));
    await waitFor(() => expect(title()).toBe('Что показать?'));
    expect(within(tour()).getByRole('button', { name: 'Закончить' })).toBeInTheDocument();
    await task(user, 'Посчитать группу');
    await next(user);
    await waitFor(() => expect(title()).toBe('Выберите «Розетки»'));
    await next(user);
    await waitFor(() => expect(title()).toMatch(/^Впишите/));
    expect(stored().order).toEqual([own.id]);
    expect(stored().list[0].name).toBe('Мой объект');
    await user.keyboard('{Escape}');
    expect(document.querySelector('.tour')).toBeNull();
    expect(document.querySelector('.pj-name')).toHaveTextContent('Мой объект');
  });

  it('goes back over the closed menu and from the first step to the tasks', async () => {
    firstRun();
    const user = userEvent.setup();
    render(<App />);
    await menu(user);
    await task(user, 'Посчитать группу');
    await next(user);
    await waitFor(() => expect(title()).toBe('Выберите «Розетки»'));
    await next(user);
    await waitFor(() => expect(title()).toMatch(/^Впишите/));
    await user.click(within(tour()).getByRole('button', { name: 'Назад' }));
    expect(title()).toBe(TASKS[0].steps[0].title);
    await user.click(within(tour()).getByRole('button', { name: 'Назад' }));
    expect(title()).toBe('Что показать?');
  });

  it('walks by Tab between the hint and the highlighted button', async () => {
    firstRun();
    const user = userEvent.setup();
    render(<App />);
    await menu(user);
    await task(user, 'Собрать щиток');
    await waitFor(() => expect(within(tour()).getByRole('button', { name: 'Дальше' })).toHaveFocus());
    await user.tab();
    expect(document.querySelector('.tabs [data-tour="panel"]')).toHaveFocus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(title()).toBe('Нажмите «Сборка»'));
    expect(within(tour()).getByRole('button', { name: 'Дальше' })).toHaveFocus();
  });

  it('closes for good', async () => {
    firstRun();
    const user = userEvent.setup();
    render(<App />);
    await menu(user);
    await user.click(within(tour()).getByRole('button', { name: 'Закрыть обучение' }));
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

describe('news cards', () => {
  const mount = () => {
    const onScene = vi.fn<(s: TourScene) => void>();
    render(<Onboarding mode={TOUR_MODE.FRESH} onScene={onScene} onPlace={() => undefined} onTrain={() => undefined} onClose={() => undefined} />);
    return { onScene };
  };

  it('asks the app to show the right scene for each step', () => {
    const { onScene } = mount();
    for (const s of FRESH) {
      expect(onScene).toHaveBeenLastCalledWith(s.scene);
      key('ArrowRight');
    }
  });

  it('pages with horizontal swipes on touch screens', () => {
    mount();
    const swipe = (from: number, to: number) => {
      fireEvent.touchStart(tour(), { touches: [{ clientX: from, clientY: 300 }] });
      fireEvent.touchEnd(tour(), { changedTouches: [{ clientX: to, clientY: 300 }] });
    };
    swipe(300, 120);
    expect(title()).toBe(FRESH[1].title);
    swipe(300, 280);
    expect(title()).toBe(FRESH[1].title);
    swipe(100, 300);
    expect(title()).toBe(FRESH[0].title);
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
    expect(item.textContent).toMatch(/Щиток как настоящий.*квартира в 3D.*подщитки/);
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
      expect(tour().querySelectorAll('dt')).toHaveLength(factsFor(s, ACCOUNT_ON).length);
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
