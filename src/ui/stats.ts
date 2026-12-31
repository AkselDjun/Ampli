import { useSyncExternalStore } from 'react';
import { tell } from '../cloud/tell';
import { APP_VERSION } from '../core/version';
import { STATS_ID } from './statsId';

export type StatsChoice = 'yes' | 'no';
export type StatsParams = Record<string, string | number | boolean>;
type Command = [string, ...unknown[]];

export const STATS_KEY = 'ampli-stats';

const subs = new Set<() => void>();
let frame: HTMLIFrameElement | null = null;
let ready = false;
let queue: Command[] = [];

export function readChoice(): StatsChoice | null {
  try {
    const v = localStorage.getItem(STATS_KEY);
    return v === 'yes' || v === 'no' ? v : null;
  } catch (e) {
    void e;
    return null;
  }
}

let choice: StatsChoice | null = readChoice();

const TITLES: Record<string, string> = {
  groups: 'Группы',
  edit: 'Карточка группы',
  net: 'Параметры сети',
  proj: 'Проекты',
  est: 'Смета',
  panel: 'Щиток',
  work: 'Приёмка',
  lib: 'Мои данные',
  cmp: 'Сравнение',
  rooms: 'Комнаты',
  shop: 'Где купить',
  old: 'Старая проводка',
  floor: 'Тёплый пол',
  weak: 'Слаботочка',
  plan: 'Черновик по планировке',
  new: 'Новый проект',
  quote: 'Прикинуть цену',
  norms: 'Вопрос по нормам',
  call: 'Поиск неисправности',
  grid: 'Подключение к сети',
  fplan: 'План помещения',
  team: 'Бригада',
  calc: 'Калькулятор'
};

const pageTitle = (page: string): string => {
  const [head, tab] = page.split('/');
  const name = TITLES[head] ?? head;
  return tab ? name + ': ' + tab : name;
};

const siteRoot = (): string => new URL('calc' in document.body.dataset ? '../' : './', window.location.href).href;

const referrerOrigin = (): string => {
  try {
    const { origin } = new URL(document.referrer);
    return origin === window.location.origin ? '' : origin + '/';
  } catch (e) {
    void e;
    return '';
  }
};

const post = (cmd: Command): void => {
  if (ready) tell(frame?.contentWindow, cmd);
  else queue.push(cmd);
};

const pageParams = (page: string): StatsParams => ({ page_location: siteRoot() + page, page_title: pageTitle(page), page_referrer: referrerOrigin() });

function start(page: string): void {
  const el = document.createElement('iframe');
  el.hidden = true;
  el.tabIndex = -1;
  el.title = 'Статистика';
  el.setAttribute('aria-hidden', 'true');
  el.addEventListener('load', () => {
    if (frame !== el) return;
    ready = true;
    const waiting = queue;
    queue = [];
    waiting.forEach(post);
  });
  el.src = siteRoot() + 'stats.html';
  frame = el;
  const params = { ...pageParams(page), app_version: APP_VERSION, allow_google_signals: false, allow_ad_personalization_signals: false };
  post(['set', params]);
  post(['config', STATS_ID, params]);
  document.body.append(el);
}

function stop(): void {
  frame?.remove();
  frame = null;
  ready = false;
  queue = [];
  const host = window.location.hostname.split('.');
  const names = document.cookie.split(';').map(c => c.split('=')[0].trim()).filter(n => n === '_ga' || n.startsWith('_ga_'));
  for (const name of names) {
    const gone = name + '=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    document.cookie = gone;
    host.forEach((_, i) => { document.cookie = gone + '; domain=.' + host.slice(i).join('.'); });
  }
}

export const statsAllowed = (): boolean => !!STATS_ID && choice === 'yes';

export function trackPage(page: string): void {
  if (!statsAllowed()) return;
  if (!frame) {
    start(page);
    return;
  }
  const params = pageParams(page);
  post(['set', params]);
  post(['event', 'page_view', { ...params, app_version: APP_VERSION }]);
}

export function track(name: string, params: StatsParams = {}): void {
  if (statsAllowed() && frame) post(['event', name, { ...params, app_version: APP_VERSION }]);
}

export function setStatsChoice(v: StatsChoice): void {
  choice = v;
  try {
    localStorage.setItem(STATS_KEY, v);
  } catch (e) {
    void e;
  }
  if (v === 'no') stop();
  subs.forEach(f => f());
}

export function resetStats(): void {
  stop();
  choice = readChoice();
  subs.forEach(f => f());
}

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export const useStatsChoice = (): StatsChoice | null => useSyncExternalStore(subscribe, () => choice, () => choice);
