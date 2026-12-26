import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent, act, within, waitFor } from '@testing-library/react';
import { App } from '../../ui/App';
import { LIB_KEY } from '../../store/lib';
import { btn, byLabel, change, click, dlg, isOpen, wide, toastText, openProjects, openNetwork, netCard, netOpen, sendGo, cardGo } from './util';
import { stored } from '../stored';

vi.setConfig({ testTimeout: 60000 });

const list = () => document.querySelector('.col-list') as HTMLElement;
const open = (title: string) => {
  if (title === 'Проекты') openProjects();
  else if (title === 'Комнаты') {
    click(list(), 'Добавить группу');
    click(list(), /\|Из комнат /);
  }
  else click(document.querySelector('nav.tabs') as HTMLElement, title === 'Приёмка' ? /Приёмка/ : /Смета/);
  return dlg(title);
};
const net = () => {
  openNetwork();
  return netCard();
};

describe('NetCard', () => {
  it('changes every config field via segments and steppers', () => {
    wide(true);
    render(<App />);
    const d = net();
    const seg = (n: string, v: string) => fireEvent.click(d.querySelector('input[name="' + n + '"][value="' + v + '"]') as HTMLElement);
    seg('sup', '3');
    expect(stored().list[0].cfg.supply).toBe(3);
    seg('sup', '1');
    seg('met', 'open');
    expect(d.querySelector('input[name="drop"]')).toBeNull();
    seg('prot', 'rcd');
    expect(stored().list[0].cfg.prot).toBe('rcd');
    seg('prot', 'rcbo');
    const pick = (n: string, v: string) => change(d.querySelector('select[name="' + n + '"]') as HTMLElement, v);
    pick('box', 'gkl');
    expect(stored().list[0].cfg.box).toBe('gkl');
    pick('box', 'auto');
    pick('inCable', 'frls');
    expect(stored().list[0].cfg.inCable).toBe('frls');
    pick('grpCable', 'nym');
    expect(stored().list[0].cfg.grpCable).toBe('nym');
    seg('mins', 'norm');
    seg('mins', 'safe');
    for (const l of ['Потеря напряжения от ВРУ до щитка квартиры, %', 'Сопротивление петли фаза-нуль питающей сети, Ом', 'Выделенная мощность, кВт', 'Коэффициент одновременности', 'Поправка на группировку кабелей', 'Запас по номиналу группового автомата']) {
      const inp = byLabel(d, l);
      const row = inp.parentElement as HTMLElement;
      const before = inp.value;
      const btns = row.querySelectorAll('button');
      expect(btns, l).toHaveLength(l === 'Выделенная мощность, кВт' ? 2 : 0);
      btns.forEach(b => fireEvent.click(b));
      change(inp, '0.9');
      expect(inp.value).not.toBe('');
      expect(before).not.toBeUndefined();
    }
    expect(stored().list[0].cfg.method).toBe('open');
  });

  it('sorts the settings into tabs and shows the result above them', () => {
    wide(true);
    render(<App />);
    const d = net();
    const at = (id: string) => d.querySelector('#nc-tp-' + id) as HTMLElement;
    expect(Array.from(d.querySelectorAll('[role="tab"]')).map(x => x.textContent)).toEqual(['Ввод', 'Щиток', 'Проводка групп']);
    expect([at('in').hidden, at('panel').hidden]).toEqual([false, true]);
    ['obj', 'sup', 'inCable'].forEach(n => expect(at('in').querySelector('[name="' + n + '"]'), n).toBeTruthy());
    ['vr', 'spd', 'prot', 'afdd', 'haveBox', 'haveIn'].forEach(n => expect(at('panel').querySelector('[name="' + n + '"]'), n).toBeTruthy());
    ['met', 'grpCable', 'mins', 'box'].forEach(n => expect(at('lines').querySelector('[name="' + n + '"]'), n).toBeTruthy());
    click(d, 'Щиток');
    expect([at('in').hidden, at('panel').hidden]).toEqual([true, false]);
    expect(d.querySelector('.ed-res')).toHaveTextContent(/ВводнойC\d+.*Мощность.*выделено 12/);
    expect(d.querySelectorAll('.nc-t .tip')).toHaveLength(0);
    d.querySelectorAll('.nc-r').forEach(r => expect(r.querySelectorAll('.nc-l small, .nc-l .err'), r.textContent ?? '').toHaveLength(1));
  });

  it('stands first in the group list and gives way to a picked or a new group', () => {
    wide(true);
    render(<App />);
    const row = document.querySelector('.nrow') as HTMLElement;
    expect(row).toHaveTextContent('Параметры сети');
    fireEvent.click(row);
    expect(netOpen()).toBe(true);
    expect(row).toHaveAttribute('aria-current', 'true');
    expect(document.querySelector('.rows .row.sel')).toBeNull();
    fireEvent.click(document.querySelectorAll<HTMLElement>('.rows .row')[2]);
    expect(netOpen()).toBe(false);
    expect(document.querySelectorAll('.rows .row')[2]).toHaveClass('sel');
    fireEvent.click(row);
    click(list(), 'Добавить группу');
    click(document, /\|Силовая Плита/);
    expect(netOpen()).toBe(false);
  });

  it('marks the row and the card when the allocated power is exceeded', async () => {
    wide(true);
    render(<App />);
    const d = net();
    change(byLabel(d, 'Выделенная мощность, кВт'), '3');
    await waitFor(() => expect(document.querySelector('.nrow .st')).toHaveClass('bad'));
    expect(d.querySelector('.pill')).toHaveTextContent('Нарушение');
    expect(d.querySelector('.pfit')).toBeTruthy();
  });

  it('opens as a separate screen on a phone and returns to the list', () => {
    wide(false);
    render(<App />);
    const view = () => (document.querySelector('#app') as HTMLElement).dataset.view;
    fireEvent.click(document.querySelector('.nrow') as HTMLElement);
    expect(view()).toBe('edit');
    expect(document.querySelector('.ab-title')).toHaveTextContent('Параметры сети');
    click(document.querySelector('.ab-edit') as HTMLElement, 'Готово');
    expect(netOpen()).toBe(false);
    expect(view()).toBe('groups');
  });

  it('loads sample and blank from the projects window with armed buttons', () => {
    wide(true);
    render(<App />);
    let d = open('Проекты');
    cardGo(d, 'Заменить группы…');
    click(d, 'Начать с нуля');
    click(d, 'Удалить группы и смету?');
    expect(isOpen('Проекты')).toBe(false);
    expect(document.querySelectorAll('.rows .row').length).toBe(0);
    d = open('Проекты');
    cardGo(d, 'Заменить группы…');
    click(d, 'Загрузить пример');
    click(d, 'Заменить группы примером?');
    expect(document.querySelectorAll('.rows .row').length).toBeGreaterThan(3);
  });

  it('armed button disarms after 3 seconds', () => {
    vi.useFakeTimers();
    wide(true);
    render(<App />);
    const d = open('Проекты');
    cardGo(d, 'Заменить группы…');
    click(d, 'Начать с нуля');
    expect(btn(d, 'Удалить группы и смету?')).toBeTruthy();
    act(() => { vi.advanceTimersByTime(3100); });
    expect(btn(d, 'Начать с нуля')).toBeTruthy();
  });
});

describe('ProjectsSheet', () => {
  it('edits metadata', () => {
    wide(true);
    render(<App />);
    const d = open('Проекты');
    const card = d.querySelector('.pjh-side') as HTMLElement;
    click(card, 'Изменить');
    change(card.querySelector('[id^="pjName-"]') as HTMLElement, 'Дом');
    change(card.querySelector('[id^="pjAddr-"]') as HTMLElement, 'Минск');
    change(card.querySelector('[id^="pjClient-"]') as HTMLElement, 'Иванов');
    change(card.querySelector('[id^="pjAuthor-"]') as HTMLElement, 'Петров');
    const p = stored().list[0];
    expect([p.name, p.address, p.client, p.author]).toEqual(['Дом', 'Минск', 'Иванов', 'Петров']);
    click(card, 'Готово');
    expect(card.textContent).toContain('Иванов');
  });

  it('creates projects from templates, blank, own templates; stove toggle', () => {
    vi.useFakeTimers();
    render(<App />);
    const radio = (d: HTMLElement, name: string | RegExp) => fireEvent.click(within(d).getByRole('radio', { name }));
    const make = (pickTpl: string | RegExp, gas = false) => {
      click(open('Проекты'), '+ Новый проект');
      const np = dlg('Новый проект');
      radio(np, /Вручную/);
      if (gas) radio(np, 'Газовая');
      radio(np, pickTpl);
      click(np, 'Создать проект');
      act(() => { vi.advanceTimersByTime(10); });
    };
    make(/Студия/, true);
    expect(stored().order.length).toBe(2);
    expect(stored().list.find(x => x.id === stored().cur)?.name).toBe('Студия');
    make(/Пустой проект/);
    expect(stored().order.length).toBe(3);
    expect(stored().list.find(x => x.id === stored().cur)?.name).toContain('Проект 3');
    const d = open('Проекты');
    click(d, /^Действия: /);
    click(d, 'Сохранить как шаблон');
    expect(JSON.parse(localStorage.getItem(LIB_KEY) as string).templates.length).toBe(1);
    fireEvent.keyDown(document, { key: 'Escape' });
    make(/Мой шаблон/);
    expect(stored().order.length).toBe(4);
    act(() => { vi.advanceTimersByTime(6000); });
    expect(toastText()).toBe('');
  });

  it('finds a project by name, address, client or executor', () => {
    wide(true);
    render(<App />);
    let d = open('Проекты');
    const card = () => d.querySelector('.pjh-side') as HTMLElement;
    for (let i = 0; i < 3; i++) cardGo(card(), 'Копировать проект');
    click(card(), 'Изменить');
    change(card().querySelector('[id^="pjAddr-"]') as HTMLElement, 'Гомель, Советская 5');
    fireEvent.keyDown(document, { key: 'Escape' });
    d = open('Проекты');
    const q = within(d).getByRole('searchbox', { name: /Найти проект/ });
    change(q, 'гомель');
    expect(d.querySelectorAll('.pjh-row').length).toBe(1);
    change(q, 'нет такого');
    expect(d.querySelectorAll('.pjh-row').length).toBe(0);
    expect(d.textContent).toContain('Ничего не нашли');
  });

  it('opens the new project window from the sample banner', () => {
    render(<App />);
    click(list(), 'Создать свой проект');
    expect(isOpen('Новый проект')).toBe(true);
  });

  it('opens, duplicates, archives and deletes projects', () => {
    render(<App />);
    let d = open('Проекты');
    click(d, '+ Новый проект');
    const np = dlg('Новый проект');
    fireEvent.click(within(np).getByRole('radio', { name: /Вручную/ }));
    click(np, 'Создать проект');
    d = open('Проекты');
    click(d, /^Действия: /);
    click(d, 'Копировать проект');
    expect(stored().order.length).toBe(3);
    const name = 'Пример: двухкомнатная квартира';
    fireEvent.click(Array.from(d.querySelectorAll<HTMLElement>('.pjh-open')).find(x => x.textContent === name) as HTMLElement);
    expect(isOpen('Проекты')).toBe(false);
    expect(stored().list.find(x => x.id === stored().cur)?.name).toBe(name);
    d = open('Проекты');
    click(d, new RegExp('^Действия: ' + name));
    click(d, 'В архив');
    expect(d.querySelector('.pjh-chip[aria-pressed="true"]')?.textContent).toContain('Все');
    expect(Array.from(d.querySelectorAll('.pjh-name')).map(x => x.textContent)).not.toContain(name);
    click(d, /\|Архив/);
    expect(Array.from(d.querySelectorAll('.pjh-name')).map(x => x.textContent)).toEqual([name]);
    click(d, new RegExp('^Действия: ' + name));
    click(d, 'Удалить…');
    const del = dlg('Удалить проект?');
    expect(del.textContent).toContain(name);
    click(del, 'Удалить проект');
    expect(stored().order.length).toBe(2);
    expect(isOpen('Удалить проект?')).toBe(false);
  });

  it('exports to file', () => {
    vi.useFakeTimers();
    const create = vi.fn(() => 'blob:x');
    const revoke = vi.fn();
    (URL as unknown as Record<string, unknown>).createObjectURL = create;
    (URL as unknown as Record<string, unknown>).revokeObjectURL = revoke;
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    wide(true);
    render(<App />);
    const d = open('Проекты');
    sendGo(d, 'Сохранить в файл');
    expect(create).toHaveBeenCalled();
    expect(clickSpy).toHaveBeenCalled();
    expect(toastText()).toBe('Файл сохранён');
    act(() => { vi.advanceTimersByTime(2100); });
    expect(revoke).toHaveBeenCalled();
  });

  it('reports export failure', () => {
    (URL as unknown as Record<string, unknown>).createObjectURL = () => { throw new Error('no'); };
    wide(true);
    render(<App />);
    const d = open('Проекты');
    sendGo(d, 'Сохранить в файл');
    expect(toastText()).toContain('Не удалось сохранить');
  });

  const importFile = async (d: HTMLElement, text: string, type = 'application/json') => {
    const input = d.querySelector('input[type="file"]') as HTMLInputElement;
    const f = new File([text], 'p.json', { type });
    const before = toastText();
    fireEvent.change(input, { target: { files: [f] } });
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    for (let t = 0; t < 40 && toastText() === before; t++) {
      await act(async () => { await new Promise(r => setTimeout(r, 25)); });
    }
  };

  it('imports projects from a file in all shapes and handles bad input', async () => {
    render(<App />);
    const d = open('Проекты');
    const clickInput = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    click(d, 'Файл и примеры');
    click(d, /\|Открыть файл/);
    expect(clickInput).toHaveBeenCalled();
    const status = toastText;
    const proj = { name: 'Имп', lines: [], cfg: {} };
    await importFile(d, JSON.stringify(proj));
    expect(status()).toContain('Добавлено проектов: 1');
    await importFile(d, JSON.stringify([proj, proj]));
    expect(status()).toContain('Добавлено проектов: 2');
    await importFile(d, JSON.stringify({ list: [proj] }));
    expect(status()).toContain('Добавлено проектов: 1');
    await importFile(d, '{bad');
    expect(status()).toContain('не похож');
    await importFile(d, JSON.stringify(5));
    expect(status()).toContain('не похож');
    await importFile(d, 'null');
    expect(status()).toContain('не похож');
    await importFile(d, JSON.stringify({ list: [] }));
    expect(status()).toContain('нет проекта');
    fireEvent.change(d.querySelector('input[type="file"]') as HTMLElement, { target: { files: [] } });
    expect(stored().order.length).toBeGreaterThan(3);
  });

  it('refuses a project or backup from a newer version of Ampli', async () => {
    render(<App />);
    const d = open('Проекты');
    const before = stored().list.length;
    await importFile(d, JSON.stringify({ schema: 109, name: 'Будущее', lines: [], cfg: {} }));
    expect(toastText()).toBe('Файл из более новой версии Ampli. Обновите страницу');
    await importFile(d, JSON.stringify([{ name: 'Сейчас', lines: [], cfg: {} }, { schema: 109, name: 'Будущее', lines: [], cfg: {} }]));
    expect(toastText()).toContain('более новой версии');
    await importFile(d, JSON.stringify({ app: 'ampli', kind: 'backup', version: 1, schema: 109, list: [{ name: 'X', cfg: {}, lines: [] }] }));
    expect(toastText()).toContain('более новой версии');
    await act(async () => { await new Promise(r => setTimeout(r, 450)); });
    expect(stored().list).toHaveLength(before);
    expect(document.body.textContent).not.toContain('Будущее');
  });

  it('rejects oversized and damaged backup files before changing projects', async () => {
    render(<App />);
    const d = open('Проекты');
    const input = d.querySelector('input[type="file"]') as HTMLInputElement;
    const before = stored().list.length;
    const huge = new File(['{}'], 'huge.json', { type: 'application/json' });
    Object.defineProperty(huge, 'size', { value: 33 * 1024 * 1024 });
    fireEvent.change(input, { target: { files: [huge] } });
    await waitFor(() => expect(toastText()).toContain('больше 32 МБ'));
    await importFile(d, JSON.stringify({ app: 'ampli', kind: 'backup', version: 2, list: [{ name: 'X', cfg: {}, lines: [] }], photos: { bad: { type: 'image/jpeg', data: '!' } } }));
    expect(toastText()).toContain('повреждена');
    expect(stored().list).toHaveLength(before);
  });

  it('reports a file read error', () => {
    class BadReader {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      result = '';
      readAsText() { this.onerror?.(); }
    }
    vi.stubGlobal('FileReader', BadReader);
    render(<App />);
    const d = open('Проекты');
    fireEvent.change(d.querySelector('input[type="file"]') as HTMLElement, { target: { files: [new File(['x'], 'a.json')] } });
    expect(toastText()).toContain('Не удалось прочитать');
    vi.unstubAllGlobals();
  });
});

const openCalc = () => {
  const d = open('Приёмка');
  fireEvent.click(within(d).getByRole('tab', { name: 'Расчёт' }));
  return d;
};

describe('estimate and calculation', () => {
  it('renders groups, spec, schematic; edits prices; copies report', async () => {
    const write = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    wide(true);
    render(<App />);
    const e = open('Смета');
    const price = e.querySelector('.price-in') as HTMLInputElement;
    change(price, '12.5');
    expect(JSON.parse(localStorage.getItem(LIB_KEY) as string).prices).toBeTruthy();
    expect(e.textContent).toContain('в итог материалов они не вошли');
    change(price, '');
    const d = openCalc();
    expect(d.querySelectorAll('#wk-tp-calc tbody tr').length).toBeGreaterThan(5);
    expect(d.querySelector('svg.schem')).toBeNull();
    fireEvent.click(within(d).getByRole('tab', { name: 'Схема А3' }));
    expect(d.querySelector('svg.schem')).toBeTruthy();
    expect(d.querySelectorAll('#wk-tp-calc tbody tr')).toHaveLength(0);
    fireEvent.click(within(d).getByRole('tab', { name: 'Расчёт' }));
    click(d, 'Скопировать отчёт');
    await act(async () => { await Promise.resolve(); });
    expect(write).toHaveBeenCalled();
    expect(toastText()).toBe('Отчёт скопирован');
  });

  it('falls back to a selectable textarea when clipboard fails and clears status', async () => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('x')) }, configurable: true });
    render(<App />);
    const d = openCalc();
    click(d, 'Скопировать отчёт');
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(d.querySelector('textarea')).toBeTruthy();
    act(() => { vi.advanceTimersByTime(4600); });
    expect(toastText()).toBe('');
  });

  it('shows empty groups, three-phase columns and unfit rows', () => {
    wide(true);
    render(<App />);
    let d = open('Проекты');
    cardGo(d, 'Заменить группы…');
    click(d, 'Начать с нуля');
    click(d, 'Удалить группы и смету?');
    fireEvent.click(document.querySelector('.start-ty[data-t="socket"]') as HTMLElement);
    d = net();
    fireEvent.click(d.querySelector('input[name="sup"][value="3"]') as HTMLElement);
    fireEvent.keyDown(document, { key: 'Escape' });
    d = openCalc();
    expect(d.textContent).toContain('нет приборов');
    expect(d.textContent).toContain('Фаза');
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(document.querySelectorAll<HTMLElement>('.rows .row')[0]);
    fireEvent.click(btn(document.querySelector('.col-edit') as HTMLElement, '+ Свой прибор'));
    change(byLabel(document.querySelector('.col-edit') as HTMLElement, 'Мощность, Вт'), '90000');
    d = openCalc();
    expect(d.textContent).toContain('—');
  });
});

