import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { KEY } from '../../store/storage';
import { LIB_KEY } from '../../store/lib';
import { PL_KEY, loadPicks } from '../../store/pricelists';
import { sampleProject } from '../../core/project';
import { click, dlg, isOpen, wide, toastText } from './util';

vi.setConfig({ testTimeout: 60000 });

const nav = () => document.querySelector('nav.tabs') as HTMLElement;
const lib = () => JSON.parse(localStorage.getItem(LIB_KEY) as string);
const csv = (text: string, name = 'opt.csv') => {
  const f = new File([text], name, { type: 'text/csv' });
  Object.defineProperty(f, 'arrayBuffer', { value: () => Promise.resolve(new TextEncoder().encode(text).buffer) });
  return f;
};
const openShop = () => {
  click(nav(), /Смета/);
  click(dlg('Смета'), 'Где купить');
  return dlg('Где купить');
};
const upload = async (d: HTMLElement, f: File) => {
  const input = d.querySelector('input[type="file"]') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [f], configurable: true });
  fireEvent.change(input);
};

afterEach(() => localStorage.clear());

describe('Where to buy', () => {
  it('opens from the report and lists every spec item with search links', () => {
    const p = sampleProject();
    localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
    render(<App />);
    const d = openShop();
    expect(isOpen('Где купить')).toBe(true);
    const items = d.querySelectorAll('.shop-i');
    expect(items.length).toBeGreaterThan(5);
    const links = Array.from(items[1].querySelectorAll('a')) as HTMLAnchorElement[];
    expect(links.map(a => a.textContent)).toEqual(['Найти']);
    const where = screen.getByRole('combobox', { name: 'Магазин' }) as HTMLSelectElement;
    expect(Array.from(where.options).map(o => o.textContent)).toEqual(['Onliner', '21vek', 'shop.by', 'Mile', 'wsd.by', 'ankron.by', 'mirelectriki.by', '220shop.by', 'ekk.by', 'oek.by', 'set-light.by', 'elemor.by', 'mapelectrika.by', '7amper.by · Брест', 'ksk.by · Гомель', 'все']);
    fireEvent.change(where, { target: { value: 'onliner' } });
    expect((items[1].querySelector('a') as HTMLAnchorElement).getAttribute('aria-label')).toMatch(/на Onliner$/);
    expect(localStorage.getItem('ampli-shop')).toBe('onliner');
    links.forEach(a => {
      expect(a.href).toContain('https://catalog.onliner.by/search?query=');
      expect(a.target).toBe('_blank');
      expect(a.rel).toContain('noopener');
    });
    expect(d.querySelector('.shop-offer')).toBeNull();
    expect(within(d).queryByRole('button', { name: 'Подставить в смету' })).toBeNull();
  });

  it('finds an item by name or size, narrows the list to a section and resets both', () => {
    render(<App />);
    const d = openShop();
    const names = () => Array.from(d.querySelectorAll('.shop-i .shop-n b')).map(b => b.textContent ?? '');
    const all = names().length;
    const find = within(d).getByRole('searchbox', { name: 'Найти позицию' });
    fireEvent.change(find, { target: { value: 'ввг 3х2,5' } });
    expect(names().length).toBeGreaterThan(0);
    expect(names().every(n => n.includes('3×2,5'))).toBe(true);
    fireEvent.change(find, { target: { value: 'насос' } });
    expect(names()).toEqual([]);
    fireEvent.click(within(d).getByRole('button', { name: 'Показать все' }));
    expect(names()).toHaveLength(all);
    fireEvent.change(within(d).getByRole('combobox', { name: 'Раздел списка' }), { target: { value: 'Кабель и провод' } });
    expect(within(d).getAllByRole('region').map(r => r.getAttribute('aria-label'))).toEqual(['Кабель и провод']);
  });

  it('adds the electrician own shop and searches in the city of the project', () => {
    const p = { ...sampleProject(), address: 'г. Лида, ул. Мира 4' };
    localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
    render(<App />);
    const d = openShop();
    const where = screen.getByRole('combobox', { name: 'Магазин' }) as HTMLSelectElement;
    expect(where.value).toBe('all');
    expect(where.selectedOptions[0].textContent).toBe('все · Лида');
    const link = () => d.querySelectorAll('.shop-i')[1].querySelector('a') as HTMLAnchorElement;
    expect(decodeURIComponent(link().href)).toContain('купить Лида');
    fireEvent.click(within(d).getByRole('button', { name: 'Свой магазин' }));
    const site = screen.getByRole('textbox', { name: 'Адрес сайта магазина' });
    fireEvent.change(site, { target: { value: 'не сайт' } });
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }));
    expect(where.value).toBe('all');
    fireEvent.change(site, { target: { value: 'https://www.Elektrika-Lida.by/catalog?x=1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }));
    expect(where.value).toBe('own:elektrika-lida.by');
    expect(decodeURIComponent(link().href)).toContain('site:elektrika-lida.by');
    expect(JSON.parse(localStorage.getItem('ampli-lib-v1') as string).shops).toEqual([{ id: 'own:elektrika-lida.by', name: 'elektrika-lida.by', site: 'elektrika-lida.by' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Удалить магазин elektrika-lida.by' }));
    expect(where.value).toBe('all');
  });

  it('loads a price list, finds the cheapest match and applies the prices to the estimate', async () => {
    const s = sampleProject();
    const p = { ...s, cfg: { ...s.cfg, prot: 'rcbo' } };
    localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
    render(<App />);
    const d = openShop();
    const first = Array.from(d.querySelectorAll('.shop-i b')).map(b => b.textContent as string);
    const breaker = first.find(n => /^Дифавтомат 1P\+N C16 30 мА$/.test(n)) as string;
    expect(breaker).toBeTruthy();
    const rows = ['Наименование;Цена', 'Автомат ВА47 1P C10;5,5', 'Автомат ВА47 1P C10 дорогой;9', 'Дифавтомат 1P+N C16 30 мА;21', 'Дифавтомат 1P+N C16 30 мА EKF;19,5', 'Шина N на DIN-рейку;3'].join('\n');
    await upload(d, csv(rows));
    await waitFor(() => expect(d.querySelector('.pl-list')).toBeTruthy());
    expect(d.querySelector('.pl-list')?.textContent).toContain('opt');
    expect(JSON.parse(localStorage.getItem(PL_KEY) as string)).toHaveLength(1);
    expect(toastText()).toMatch(/Загружено позиций: 5/);
    const foot = d.querySelector('.sheet-foot') as HTMLElement;
    expect(foot.textContent).toMatch(/Найдено цен/);
    const select = d.querySelector('select[aria-label^="Вариант для"]') as HTMLSelectElement;
    expect(select).toBeTruthy();
    expect(select.options[0].textContent).toContain('19,5');
    fireEvent.change(select, { target: { value: '1' } });
    expect(select.options[select.selectedIndex].textContent).toContain('21');
    click(d, 'Подставить в смету');
    expect(toastText()).toMatch(/Цены подставлены в смету/);
    expect(Object.keys(lib().prices).length).toBeGreaterThan(0);
    expect(Object.values(lib().prices as Record<string, number>)).toContain(3);
  });

  it('offers the best prices of the shops, a plan with fewer shops and a list to copy', async () => {
    const at = new Date().toISOString().slice(0, 10);
    const shops = [
      { id: 'wsd', at, goods: [['Кабель ВВГнг(А)-LS 3x2,5', 4, '/cable'], ['Автомат 1P C16', 9, '/c16']] },
      { id: 'ankron', at, goods: [['Автомат 1P C16', 5, '/c16a']] }
    ];
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ v: 1, shops }))));
    const write = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    const p = sampleProject();
    localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
    render(<App />);
    const d = openShop();
    const open = () => Array.from(d.querySelectorAll<HTMLAnchorElement>('.shop-open')).map(a => a.href);
    await waitFor(() => expect(open()).toContain('https://ankron.by/c16a'));
    expect(open()).toContain('https://wsd.by/cable');
    const plans = within(d).getByRole('group', { name: 'Как покупать' });
    expect(within(plans).getAllByRole('button')).toHaveLength(2);
    fireEvent.click(within(plans).getByRole('button', { name: /В одном магазине/ }));
    expect(open()).toContain('https://wsd.by/c16');
    expect(localStorage.getItem('ampli-shop-plan')).toBe('one');
    click(d, 'Список по магазинам');
    await waitFor(() => expect(write).toHaveBeenCalledWith(expect.stringContaining('https://wsd.by/cable')));
    fireEvent.click(within(d).getByRole('tab', { name: /Прайсы/ }));
    fireEvent.click(within(d).getByRole('button', { name: /^wsd\.by/ }));
    expect(open()).toEqual(['https://ankron.by/c16a']);
    expect(JSON.parse(localStorage.getItem('ampli-shop-off') as string)).toEqual(['wsd']);
  });

  it('says so when the file has no prices and when nothing in the lists matches', async () => {
    render(<App />);
    const d = openShop();
    await upload(d, csv('просто;текст\nещё;строка'));
    await waitFor(() => expect(toastText()).toMatch(/нет колонок/));
    await upload(d, csv('Наименование;Цена\nРозетка;5'));
    await waitFor(() => expect(d.querySelector('.sheet-foot')).toBeTruthy());
    expect(d.querySelectorAll('.shop-offer .muted')[0].textContent).toMatch(/Цены не нашлось/);
    expect(within(d).getByRole('button', { name: 'Подставить в смету' })).toBeDisabled();
  });

  it('removes a price list and keeps working without it', async () => {
    render(<App />);
    const d = openShop();
    await upload(d, csv('Наименование;Цена\nШина N;3', 'шины.csv'));
    await waitFor(() => expect(d.querySelector('.pl-list')).toBeTruthy());
    click(d, 'Удалить прайс шины');
    expect(d.querySelector('.pl-list')).toBeNull();
    expect(within(d).queryByRole('button', { name: 'Подставить в смету' })).toBeNull();
    expect(JSON.parse(localStorage.getItem(PL_KEY) as string)).toEqual([]);
  });

  it('reports an unreadable file and a full browser storage', async () => {
    render(<App />);
    const d = openShop();
    const bad = new File(['x'], 'a.csv');
    Object.defineProperty(bad, 'arrayBuffer', { value: () => Promise.reject(new Error('x')) });
    await upload(d, bad);
    await waitFor(() => expect(toastText()).toMatch(/Не удалось прочитать/));
    const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    await upload(d, csv('Наименование;Цена\nШина N;3'));
    await waitFor(() => expect(toastText()).toMatch(/не поместился/));
    spy.mockRestore();
    fireEvent.change(d.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [] } });
  });

  it('picks an offer by hand, remembers it and can refuse a price', async () => {
    render(<App />);
    const d = openShop();
    await upload(d, csv('Наименование;Цена\nШина N нулевая;3\nКолодка нулевая латунь;7', 'опт.csv'));
    await waitFor(() => expect(d.querySelector('.shop-offer')).toBeTruthy());
    const row = () => within(d).getByRole('button', { name: 'Уточнить поиск «Шина N (нулевая)»' }).closest('li') as HTMLElement;
    click(row(), 'Уточнить поиск «Шина N (нулевая)»');
    fireEvent.change(within(row()).getByRole('textbox', { name: 'Что искать' }), { target: { value: 'колодка' } });
    expect(decodeURIComponent((within(row()).getByRole('link', { name: /^Найти/ }) as HTMLAnchorElement).href)).toContain('колодка');
    expect(within(row()).getByRole('link', { name: '21vek' }).getAttribute('href')).toContain('https://www.21vek.by/search/?term=');
    click(row(), 'Выбрать: Колодка нулевая латунь');
    expect(row().querySelector('.shop-price')?.textContent).toContain('7');
    expect(loadPicks()['Шина N (нулевая)']).toEqual({ src: 'опт', name: 'Колодка нулевая латунь' });
    fireEvent.change(within(row()).getByRole('combobox', { name: 'Вариант для Шина N (нулевая)' }), { target: { value: 'none' } });
    expect(loadPicks()['Шина N (нулевая)']).toBeNull();
    expect((d.querySelector('.sheet-foot') as HTMLElement).textContent).toMatch(/Найдено цен: 0/);
    fireEvent.click(within(d).getByRole('button', { name: /^Без цены/ }));
    expect(row()).toBeTruthy();
  });

  it('adds the chosen manufacturer to the search of devices but not of cable', () => {
    render(<App />);
    const d = openShop();
    fireEvent.change(within(d).getByRole('combobox', { name: 'Производитель' }), { target: { value: 'IEK' } });
    const href = (re: RegExp) => decodeURIComponent((within(d).getAllByRole('link', { name: re })[0] as HTMLAnchorElement).href);
    expect(href(/^Найти «Вводной автомат/)).toContain('IEK');
    expect(href(/^Найти «ВВГнг/)).not.toContain('IEK');
    expect(localStorage.getItem('ampli-shop-brand')).toBe('IEK');
  });

  it('is closed by default and the button lives in the estimate', () => {
    wide(false);
    render(<App />);
    expect(isOpen('Где купить')).toBe(false);
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Разделы' })).getByRole('button', { name: /Смета/ }));
    expect(within(dlg('Смета')).getByRole('button', { name: 'Где купить' })).toBeTruthy();
  });
});
