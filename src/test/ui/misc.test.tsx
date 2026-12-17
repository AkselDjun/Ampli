import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { LIB_KEY } from '../../store/lib';
import { byLabel, change, click, dlg, isOpen, openMeas, wide, toastText } from './util';
import { fitSize, scaleLogo, LOGO_MAX_H, LOGO_MAX_W } from '../../ui/logo';
import { Brand, IconBack } from '../../ui/Icons';
import { stored } from '../stored';

vi.setConfig({ testTimeout: 60000 });

const list = () => document.querySelector('.col-list') as HTMLElement;
const nav = () => document.querySelector('nav.tabs') as HTMLElement;
const lib = () => JSON.parse(localStorage.getItem(LIB_KEY) as string);

describe('WorkSheet', () => {
  it('toggles checklist, edits protocol and prints in three modes', () => {
    vi.useFakeTimers();
    render(<App />);
    click(nav(), /Приёмка/);
    const d = dlg('Приёмка');
    const boxes = d.querySelectorAll<HTMLInputElement>('.ck input');
    expect(boxes.length).toBeGreaterThan(3);
    fireEvent.click(boxes[0]);
    fireEvent.click(boxes[1]);
    expect(stored().list[0].checks).toBeTruthy();
    expect(d.querySelector('.wk-prog .meter')?.getAttribute('aria-label')).toContain('2 из');
    expect(d.querySelectorAll('.wk-sec').length).toBe(4);
    expect(d.querySelector('.wk-next')?.textContent).toContain('Распределение по фазам');
    fireEvent.click(boxes[1]);
    openMeas();
    const m = dlg('Щиток');
    change(m.querySelector('#pDate') as HTMLElement, '2026-03-04');
    change(m.querySelector('#pBy') as HTMLElement, 'Иванов');
    change(m.querySelector('#pDev') as HTMLElement, 'MI-3152');
    expect(stored().list[0].proto.by).toBe('Иванов');
    click(nav(), /Приёмка/);
    click(d, 'Печать протокола');
    act(() => { vi.advanceTimersByTime(60); });
    expect(document.querySelector('.printdoc')?.textContent).toContain('MI-3152');
    expect(document.querySelector('.printdoc')?.textContent).toContain('☑');
    click(d, 'Наклейки щитка');
    expect(document.querySelectorAll('.stk-i').length).toBeGreaterThan(2);
    click(d, 'Бирки кабелей');
    expect(document.querySelectorAll('.tag').length).toBeGreaterThan(2);
    act(() => { vi.advanceTimersByTime(60); });
  });

  it('fills measurements and shows verdicts in table and print', () => {
    wide(true);
    render(<App />);
    fireEvent.click(document.querySelectorAll<HTMLElement>('.rows .row')[0]);
    const ed = document.querySelector('.col-edit') as HTMLElement;
    change(byLabel(ed, 'Длина линии, м'), '10');
    change(byLabel(ed, 'Замер петли фаза-нуль, Ом'), '0.5');
    change(byLabel(ed, 'Замер сопротивления изоляции, МОм'), '200');
    change(byLabel(ed, 'Замер тока утечки, мА'), '1');
    fireEvent.click(document.querySelectorAll<HTMLElement>('.rows .row')[1]);
    change(byLabel(ed, 'Замер петли фаза-нуль, Ом'), '50');
    change(byLabel(ed, 'Замер сопротивления изоляции, МОм'), '0.1');
    change(byLabel(ed, 'Замер тока утечки, мА'), '30');
    fireEvent.click(document.querySelectorAll<HTMLElement>('.rows .row')[2]);
    change(byLabel(ed, 'Замер петли фаза-нуль, Ом'), '0.9');
    openMeas();
    const d = dlg('Щиток');
    expect(d.querySelectorAll('.pill.ok').length).toBeGreaterThan(0);
    expect(d.querySelectorAll('.pill.bad, .pill.warn').length).toBeGreaterThan(0);
    act(() => { window.dispatchEvent(new Event('beforeprint')); });
    expect(document.querySelector('.printdoc')?.textContent).toContain('Протокол замеров');
  });
});

describe('CompareSheet', () => {
  it('toggles exclusions and add-ons and resets', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Инструменты' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Сравнение вариантов/ }));
    const d = dlg('Сравнение вариантов');
    const reset = Array.from(d.querySelectorAll('button')).find(b => b.textContent === 'Сбросить') as HTMLButtonElement;
    expect(reset.disabled).toBe(true);
    const boxes = d.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    fireEvent.click(boxes[0]);
    fireEvent.click(boxes[0]);
    fireEvent.click(boxes[0]);
    expect(reset.disabled).toBe(false);
    expect(d.querySelector('.cmp.better, .cmp.worse')).toBeTruthy();
    fireEvent.click(boxes[boxes.length - 1]);
    fireEvent.click(boxes[boxes.length - 2]);
    fireEvent.click(boxes[boxes.length - 3]);
    fireEvent.click(boxes[boxes.length - 4]);
    fireEvent.click(boxes[boxes.length - 5]);
    expect(d.textContent).toContain('12 кВт');
    fireEvent.click(reset);
    expect(reset.disabled).toBe(true);
    expect(boxes[0].checked).toBe(false);
  });
});

describe('RoomsSheet', () => {
  it('adds rooms, edits apps and assembles groups', () => {
    render(<App />);
    click(list(), 'Добавить группу');
    click(list(), 'Из комнат');
    const d = dlg('Комнаты');
    const asm = () => d.querySelector('.sheet-foot .btn') as HTMLButtonElement;
    expect(asm().disabled).toBe(true);
    expect(d.textContent).toContain('Комнат пока нет');
    const presets = d.querySelectorAll<HTMLElement>('.room-add .chip');
    expect(presets.length).toBeGreaterThan(2);
    fireEvent.click(presets[0]);
    fireEvent.click(presets[1]);
    fireEvent.click(presets[presets.length - 1]);
    const rooms = d.querySelectorAll('.room');
    expect(rooms.length).toBe(3);
    const r = rooms[0] as HTMLElement;
    change(byLabel(r, 'Название комнаты'), 'Зал');
    const pick = (q: string, name: RegExp) => {
      click(r, '+ Прибор из списка');
      change(byLabel(r, 'Найти прибор для комнаты Зал'), q);
      fireEvent.click(Array.from(r.querySelectorAll<HTMLElement>('.pick li button')).find(b => name.test(b.textContent ?? '')) as HTMLElement);
    };
    pick('', /./);
    pick('чайн', /Чайник/);
    pick('водонагр', /Водонагреватель/);
    pick('люстр', /Люстра/);
    click(r, '+ Прибор из списка');
    change(byLabel(r, 'Найти прибор для комнаты Зал'), 'абракадабра');
    expect(r.querySelector('.pick-none')).not.toBeNull();
    click(r, '+ Прибор из списка');
    expect(r.querySelector('.pick')).toBeNull();
    fireEvent.click(Array.from(r.querySelectorAll('.room-tools button')).find(b => b.textContent === '+ Свой прибор') as HTMLElement);
    const apps = r.querySelectorAll('.room-app');
    expect(apps.length).toBeGreaterThan(3);
    const a = apps[apps.length - 1] as HTMLElement;
    change(byLabel(a, 'Название прибора'), 'Лампа');
    change(byLabel(a, 'Мощность, Вт'), '100');
    change(byLabel(a, 'Количество'), '2');
    change(byLabel(a, 'Тип нагрузки'), 'l');
    fireEvent.click(byLabel(apps[0] as HTMLElement, 'Удалить прибор'));
    expect(asm().disabled).toBe(false);
    click(d, 'Удалить');
    click(d, 'Точно?');
    expect(d.querySelectorAll('.room').length).toBe(2);
    click(d, /Собрать группы/);
    click(d, 'Заменить текущие группы?');
    expect(isOpen('Комнаты')).toBe(false);
    expect(stored().list[0].lines.length).toBeGreaterThan(0);
  });
});

describe('LibSheet', () => {
  const openLib = () => {
    click(document.querySelector('.appbar') as HTMLElement, 'Проекты');
    click(dlg('Проекты'), 'Файл и примеры'); click(dlg('Проекты'), /\|Мои данные/);
    return dlg('Мои данные');
  };

  it('shows empty states and edits brand, with price clearing disabled', () => {
    render(<App />);
    const d = openLib();
    expect(d.textContent).toContain('Заполнено 0 из 7');
    expect(d.textContent).toContain('нет логотипа');
    fireEvent.click(within(d).getByRole('radio', { name: 'Юрлицо' }));
    change(d.querySelector('#mdCo') as HTMLElement, 'ООО «Ампер»');
    change(d.querySelector('#mdName') as HTMLElement, 'Сидоров Пётр ');
    change(d.querySelector('#mdPhone') as HTMLElement, '+375 29 1');
    change(d.querySelector('#mdUnp') as HTMLElement, 'унп 191234560');
    expect(lib().brand).toMatchObject({ kind: 'org', company: 'ООО «Ампер»', name: 'Сидоров Пётр ', phone: '+375 29 1', unp: '191234560' });
    expect(d.querySelector('#mdUnp')?.getAttribute('aria-invalid')).toBe('true');
    expect(d.textContent).toContain('УНП не проходит проверку');
    change(d.querySelector('#mdUnp') as HTMLElement, '191234563');
    expect(d.querySelector('#mdUnp')?.getAttribute('aria-invalid')).toBeNull();
    change(d.querySelector('#mdIban') as HTMLElement, 'by13 nbrb 3600 9000 0000 2z00 ab01');
    expect(d.textContent).toContain('Счёт не проходит проверку');
    change(d.querySelector('#mdIban') as HTMLElement, 'BY13NBRB3600900000002Z00AB00');
    expect((d.querySelector('#mdIban') as HTMLInputElement).value).toBe('BY13 NBRB 3600 9000 0000 2Z00 AB00');
    expect(d.querySelector('.md-paper')?.textContent).toContain('ООО «Ампер» (Сидоров Пётр)');
    expect(d.textContent).toContain('Заполнено 3 из 7');
    click(d, /\|Заполнить: адрес/);
    expect(document.activeElement).toBe(d.querySelector('#mdAddr'));
    click(d, /\|Цены и наценки/);
    expect(d.textContent).toContain('Своих цен пока нет');
    expect(Array.from(d.querySelectorAll('button')).some(b => b.textContent === 'Очистить все цены')).toBe(false);
    click(d, /\|Шаблоны и магазины/);
    expect(d.textContent).toContain('Шаблонов пока нет');
    click(d, 'Все разделы');
    expect(d.querySelector('.md')?.getAttribute('data-open')).toBe('0');
  });

  it('manages templates and prices', () => {
    wide(true);
    render(<App />);
    click(document.querySelector('.appbar') as HTMLElement, 'Проекты');
    const pj = dlg('Проекты');
    click(pj, /^Действия: /);
    click(pj, 'Сохранить как шаблон');
    click(pj, 'Файл и примеры'); click(pj, /\|Мои данные/);
    const d = dlg('Мои данные');
    click(d, /\|Шаблоны и магазины/);
    expect(d.querySelectorAll('.md-list li').length).toBe(1);
    const tn = within(d).getByRole('textbox', { name: /^Название шаблона/ });
    fireEvent.change(tn, { target: { value: 'Моя двушка' } });
    fireEvent.blur(tn);
    expect(lib().templates[0].name).toBe('Моя двушка');
    click(d, 'Удалить');
    click(d, 'Точно?');
    expect(lib().templates.length).toBe(0);
    fireEvent.keyDown(document, { key: 'Escape' });
    click(nav(), /Отчёт/);
    fireEvent.click(within(dlg('Отчёт и спецификация')).getByRole('tab', { name: 'Смета' }));
    change(dlg('Отчёт и спецификация').querySelector('.price-in') as HTMLElement, '5');
    fireEvent.keyDown(document, { key: 'Escape' });
    click(document.querySelector('.appbar') as HTMLElement, 'Проекты');
    click(pj, 'Файл и примеры'); click(pj, /\|Мои данные/);
    click(d, /\|Цены и наценки/);
    expect(d.textContent).toContain('1 позиция');
    const pr = within(d).getAllByRole('textbox', { name: /^Цена: / })[0];
    fireEvent.change(pr, { target: { value: '7,5' } });
    fireEvent.blur(pr);
    expect(Object.values(lib().prices)).toEqual([7.5]);
    const w = d.querySelector('#mdWpanel') as HTMLInputElement;
    fireEvent.change(w, { target: { value: '120' } });
    fireEvent.blur(w);
    expect(lib().labor.panel).toBe(120);
    change(d.querySelector('#mdTier1') as HTMLElement, '15');
    expect(lib().tiers.markup).toEqual([0, 15, 0]);
    click(d, 'Очистить все цены');
    click(d, 'Точно очистить?');
    expect(lib().prices).toEqual({});
  });

  it('sets defaults for new projects and keeps own shops', () => {
    render(<App />);
    const d = openLib();
    click(d, /\|Новые проекты/);
    expect(d.textContent).toContain('как в шаблонах');
    fireEvent.change(d.querySelector('#mdProt') as HTMLSelectElement, { target: { value: 'rcbo' } });
    fireEvent.change(d.querySelector('#mdGc') as HTMLSelectElement, { target: { value: 'nym' } });
    fireEvent.change(d.querySelector('#mdMar') as HTMLSelectElement, { target: { value: '1.25' } });
    expect(lib().defs).toEqual({ prot: 'rcbo', grpCable: 'nym', margin: 1.25 });
    expect(d.textContent).toContain('дифавтоматы, NYM, запас 1,25');
    fireEvent.change(d.querySelector('#mdProt') as HTMLSelectElement, { target: { value: '' } });
    expect(lib().defs).toEqual({ grpCable: 'nym', margin: 1.25 });
    click(d, /\|Шаблоны и магазины/);
    const site = within(d).getByRole('textbox', { name: 'Сайт магазина' });
    fireEvent.change(site, { target: { value: 'https://elektrika.by/catalog' } });
    fireEvent.submit(site.closest('form') as HTMLFormElement);
    expect(lib().shops.map((x: { site: string }) => x.site)).toEqual(['elektrika.by']);
    click(d, 'Удалить');
    expect(lib().shops).toEqual([]);
  });

  it('keeps instruments with verification dates and defaults for new projects', () => {
    render(<App />);
    const d = openLib();
    click(d, /\|Замеры и гарантия/);
    expect(d.textContent).toContain('Добавьте прибор');
    click(d, '+ Добавить прибор');
    const t = lib().brand.tools[0];
    change(d.querySelector('#mdTn' + t.id) as HTMLElement, 'MI 3125 BT');
    change(d.querySelector('#mdTs' + t.id) as HTMLElement, '23170412');
    change(d.querySelector('#mdTu' + t.id) as HTMLElement, '2020-03-14');
    expect(lib().brand.tools[0]).toMatchObject({ name: 'MI 3125 BT', serial: '23170412', until: '2020-03-14' });
    expect(d.textContent).toContain('поверка истекла 14.03.2020');
    expect(d.textContent).toContain('поверка истекла: 1');
    change(d.querySelector('#mdWar') as HTMLElement, '24');
    change(d.querySelector('#mdRe') as HTMLElement, '3');
    expect(lib().brand).toMatchObject({ warranty: 24, recheck: 3 });
    click(d, 'Удалить');
    click(d, 'Точно?');
    expect(lib().brand.tools).toEqual([]);
  });

  it('uploads, replaces and removes a logo', async () => {
    class FR {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      result = 'data:image/png;base64,AAAA';
      readAsDataURL() { setTimeout(() => this.onload?.(), 0); }
    }
    class Img {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      naturalWidth = 480;
      naturalHeight = 100;
      set src(_v: string) { setTimeout(() => this.onload?.(), 0); }
    }
    vi.stubGlobal('FileReader', FR);
    vi.stubGlobal('Image', Img);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,BBBB');
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    render(<App />);
    click(document.querySelector('.appbar') as HTMLElement, 'Проекты');
    click(dlg('Проекты'), 'Файл и примеры'); click(dlg('Проекты'), /\|Мои данные/);
    const d = dlg('Мои данные');
    click(d, /\|Подпись, печать, логотип/);
    click(d, 'Загрузить логотип');
    const input = Array.from(d.querySelectorAll<HTMLInputElement>('input[type="file"]')).pop() as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['x'], 'l.png', { type: 'image/png' })] } });
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    expect(lib().brand.logo).toBe('data:image/png;base64,BBBB');
    expect(d.querySelector('.md-logo-box img[alt="Логотип"]')).toBeTruthy();
    expect(d.querySelector('img.md-av')).toBeTruthy();
    act(() => { window.dispatchEvent(new Event('beforeprint')); });
    expect(document.querySelector('.printdoc .pd-brand img')).toBeTruthy();
    click(d, 'Заменить логотип');
    fireEvent.change(input, { target: { files: [new File(['x'], 'l.txt', { type: 'text/plain' })] } });
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    expect(toastText()).toContain('Не удалось');
    fireEvent.change(input, { target: { files: [] } });
    click(d, 'Убрать логотип');
    expect(lib().brand.logo).toBe('');
    vi.unstubAllGlobals();
  });
});

describe('logo', () => {
  it('fits sizes', () => {
    expect(fitSize(0, 5)).toEqual({ w: 0, h: 0 });
    expect(fitSize(5, -1)).toEqual({ w: 0, h: 0 });
    expect(fitSize(100, 50)).toEqual({ w: 100, h: 50 });
    expect(fitSize(480, 100)).toEqual({ w: LOGO_MAX_W, h: 50 });
    expect(fitSize(100, 600)).toEqual({ w: 20, h: LOGO_MAX_H });
    expect(fitSize(10000, 1)).toEqual({ w: LOGO_MAX_W, h: 1 });
  });

  const stub = (opts: { frErr?: boolean; imgErr?: boolean; ctx?: boolean }) => {
    class FR {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      result = 'data:x';
      readAsDataURL() { setTimeout(() => (opts.frErr ? this.onerror?.() : this.onload?.()), 0); }
    }
    class Img {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      naturalWidth = 10;
      naturalHeight = 10;
      set src(_v: string) { setTimeout(() => (opts.imgErr ? this.onerror?.() : this.onload?.()), 0); }
    }
    vi.stubGlobal('FileReader', FR);
    vi.stubGlobal('Image', Img);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(opts.ctx === false ? null : ({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D));
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,Z');
  };
  const img = new File(['x'], 'a.png', { type: 'image/png' });

  it('scales, and rejects on each failure', async () => {
    stub({});
    await expect(scaleLogo(img)).resolves.toBe('data:image/png;base64,Z');
    await expect(scaleLogo(new File(['x'], 'a.txt', { type: 'text/plain' }))).rejects.toThrow('not an image');
    stub({ frErr: true });
    await expect(scaleLogo(img)).rejects.toThrow('read failed');
    stub({ imgErr: true });
    await expect(scaleLogo(img)).rejects.toThrow('decode failed');
    stub({ ctx: false });
    await expect(scaleLogo(img)).rejects.toThrow('no canvas');
    vi.unstubAllGlobals();
  });
});

describe('Icons', () => {
  it('renders brand and icons with and without class', () => {
    const { container } = render(<><Brand /><IconBack className="x" /></>);
    expect(container.querySelectorAll('svg').length).toBe(2);
    expect(container.querySelector('svg.x')).toBeTruthy();
  });
});
