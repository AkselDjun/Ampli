import { vi } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { currentToast } from '../../ui/toast';

const fits = (q: string, v: boolean): boolean => {
  const w = v ? 1440 : 390;
  const conds = [...q.matchAll(/\((min|max)-width:\s*(\d+)px\)/g)];
  if (!conds.length) return v;
  return conds.every(m => (m[1] === 'min' ? w >= Number(m[2]) : w <= Number(m[2])));
};

export const wide = (v: boolean) => {
  window.matchMedia = ((q: string) => ({
    matches: fits(q, v),
    media: q,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn()
  })) as unknown as typeof window.matchMedia;
};

export const dlg = (title: string): HTMLElement => {
  const all = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'));
  const d = all.find(x => x.querySelector('h2')?.textContent === title);
  if (!d) throw new Error('no dialog ' + title);
  return d;
};

export const isOpen = (title: string): boolean => {
  const d = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]')).find(x => x.querySelector('h2')?.textContent === title);
  return !!d && !(d.parentElement as HTMLElement).hidden;
};

export const btn = (root: ParentNode, text: string | RegExp): HTMLElement => {
  const all = Array.from(root.querySelectorAll<HTMLElement>('button'));
  const b = all.find(x => {
    const t = (x.getAttribute('aria-label') ?? '') + '|' + (x.textContent ?? '');
    return typeof text === 'string' ? (x.textContent === text || x.getAttribute('aria-label') === text || (x.textContent ?? '').startsWith(text + ': ')) : text.test(t);
  });
  if (!b) throw new Error('no button ' + String(text));
  return b;
};

export const click = (root: ParentNode, text: string | RegExp) => fireEvent.click(btn(root, text));

export const byLabel = (root: ParentNode, label: string): HTMLInputElement => {
  const el = root.querySelector<HTMLInputElement>('[aria-label="' + label + '"]');
  if (!el) throw new Error('no label ' + label);
  return el;
};

export const change = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });

export const toastText = (): string => currentToast()?.text ?? '';

export const rowNo = (n: number): HTMLElement => {
  const r = Array.from(document.querySelectorAll<HTMLElement>('.rows .row')).find(x => x.querySelector('.no')?.textContent?.startsWith('Группа ' + String(n).padStart(2, '0') + ','));
  if (!r) throw new Error('no row ' + n);
  return r;
};

export const openCompare = async () => {
  click(document.querySelector('nav.tabs') as HTMLElement, /^\|Смета/);
  click(dlg('Смета'), 'Сравнить состав щитка');
  await Promise.resolve();
};

export const openMeas = () => {
  const nav = document.querySelector('nav.tabs') as HTMLElement;
  fireEvent.click(Array.from(nav.querySelectorAll<HTMLElement>('button')).find(b => /Щиток/.test(b.textContent ?? '')) as HTMLElement);
  const tab = Array.from(document.querySelectorAll<HTMLElement>('[role="tab"]')).find(t => /^Замеры/.test(t.textContent ?? '')) as HTMLElement;
  fireEvent.click(tab);
};

export const drawer = (): HTMLElement => {
  const d = document.querySelector<HTMLElement>('.sheet[data-name="drawer"]:not([hidden]) .sheet-panel');
  if (!d) throw new Error('no drawer');
  return d;
};

export const openDrawer = (): HTMLElement => {
  fireEvent.click(document.querySelector('.pj-btn') as HTMLElement);
  return drawer();
};

export const drawerGo = (text: string | RegExp) => click(openDrawer(), text);

export const openTools = (): HTMLElement => {
  fireEvent.click(document.querySelector('.tab-tools') as HTMLElement);
  const m = document.querySelector<HTMLElement>('.tl-menu');
  if (!m) throw new Error('no tools menu');
  return m;
};

export const toolsGo = (text: string | RegExp) => click(openTools(), text);

export const openProjects = () => drawerGo('Все проекты');

export const openNetwork = () => drawerGo('Изменить параметры сети');

export const netOpen = (): boolean => !!document.querySelector('#editor[data-tour-view="network"]');

export const netCard = (): HTMLElement => {
  const d = document.querySelector<HTMLElement>('#editor[data-tour-view="network"]');
  if (!d) throw new Error('no network card');
  return d;
};

export const oldOpen = (): boolean => !!document.querySelector('.owc');

export const oldCard = (): HTMLElement => {
  const d = document.querySelector<HTMLElement>('.owc')?.closest<HTMLElement>('#editor');
  if (!d) throw new Error('no old wiring card');
  return d;
};

export const weakCard = (): HTMLElement => {
  const d = document.querySelector<HTMLElement>('.wkc')?.closest<HTMLElement>('#editor');
  if (!d) throw new Error('no weak current card');
  return d;
};

export const edTab = (name: string): HTMLElement => {
  const ed = document.querySelector('#editor') as HTMLElement;
  const b = Array.from(ed.querySelectorAll<HTMLElement>('[role="tab"]')).find(x => x.firstChild?.textContent === name);
  if (!b) throw new Error('no tab ' + name);
  fireEvent.click(b);
  return document.getElementById(b.getAttribute('aria-controls') as string) as HTMLElement;
};

export const edPop = (name: 'Автомат' | 'Защита от утечки' | 'Кабель'): HTMLElement => {
  const b = document.querySelector<HTMLElement>(`#editor [aria-label="Изменить: ${name}"]`);
  if (!b) throw new Error('no card ' + name);
  if (b.getAttribute('aria-expanded') !== 'true') fireEvent.click(b);
  return document.querySelector(`#editor [role="dialog"][aria-label="Изменить: ${name}"]`) as HTMLElement;
};

export const edMsgs = (): HTMLElement => {
  const b = document.querySelector<HTMLElement>('#editor button.lmsg');
  if (!b) throw new Error('no messages');
  if (b.getAttribute('aria-expanded') !== 'true') fireEvent.click(b);
  return document.querySelector('#editor [role="dialog"][aria-label="Замечания и советы"]') as HTMLElement;
};

export const printOne = (name: string): void => {
  fireEvent.click(document.querySelector('[data-tour-view="work"] button[aria-label="Напечатать один документ"]') as HTMLElement);
  click(document.querySelector('[role="menu"]') as HTMLElement, name);
};

const menuGo = (b: HTMLElement, item: string | RegExp) => {
  if (b.getAttribute('aria-expanded') !== 'true') fireEvent.click(b);
  const list = Array.from(b.parentElement?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
  const hit = list.find(x => { const t = x.querySelector('.dd-l')?.textContent ?? ''; return typeof item === 'string' ? t === item : item.test(t); });
  if (!hit) throw new Error('no menu item ' + String(item));
  fireEvent.click(hit);
};

export const sendOpen = (root: ParentNode) => fireEvent.click(root.querySelector('.send-b') as HTMLElement);

export const sendGo = (root: ParentNode, item: string | RegExp) => menuGo(root.querySelector('.send-b') as HTMLElement, item);

export const cardGo = (root: ParentNode, item: string | RegExp) => menuGo(root.querySelector('.pjh-card-f [aria-label="Другие действия"]') as HTMLElement, item);
