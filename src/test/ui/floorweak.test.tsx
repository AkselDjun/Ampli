import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { PrintDoc } from '../../ui/PrintDoc';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import { newFloorRoom } from '../../core/floor';
import { KEY } from '../../store/storage';
import { byLabel, change, click, dlg, toastText, wide, openNetwork, netCard, weakCard, edTab } from './util';
import { stored } from '../stored';
import { sampleProject } from '../demo';

vi.setConfig({ testTimeout: 60000 });

const box = () => document.querySelector('.col-list') as HTMLElement;
const extra = (name: string) => {
  fireEvent.click(within(document.getElementById('groups') as HTMLElement).getAllByRole('button', { name: /Добавить группу/ })[0]);
  fireEvent.click(screen.getByRole('menuitem', { name }));
};

describe('floor heating card', () => {
  it('picks a product, checks it and writes it into a group', () => {
    render(<App />);
    expect(within(box()).queryByRole('button', { name: /^Тёплый пол/ })).toBeNull();
    extra('Тёплый пол');
    const d = document.getElementById('editor') as HTMLElement;
    expect(d.querySelector('.ed-empty')).not.toBeNull();
    expect(document.querySelector('.hrow')).toHaveClass('sel');
    click(d, 'Ванная');
    click(d, 'Комната');
    const card = d.querySelectorAll<HTMLElement>('.fl-room')[0];
    expect(card.querySelector('.fl-wait')?.textContent).toContain('Введите свободную площадь');
    expect((within(card).getByLabelText('Мощность, Вт/м²') as HTMLInputElement).disabled).toBe(true);
    fireEvent.change(within(card).getByLabelText('Свободная площадь, м²'), { target: { value: '0.3' } });
    expect(card.querySelector('.fl-wait')?.textContent).toContain('меньше самого маленького мата');
    fireEvent.change(within(card).getByLabelText('Свободная площадь, м²'), { target: { value: '3.2' } });
    expect(card.querySelector('.fl-prod')?.textContent).toBe('Нагревательный мат 150 Вт/м² 3 м²');
    expect(card.textContent).toContain('ГОСТ 30331.11');
    edTab('Проверки');
    expect(d.querySelector('.ow-list')?.textContent).toContain('СН 4.04.01-2019 п.16.3.3');
    edTab('Помещения');
    const target = within(card).getByLabelText('Записать в группу') as HTMLSelectElement;
    expect(target.value).toBe('new');
    fireEvent.click(within(card).getByRole('button', { name: 'Записать' }));
    expect(toastText()).toContain('Создана группа тёплого пола: 450 Вт');
    const ls = stored().list[0].lines;
    const nl = ls[ls.length - 1];
    expect(nl).toMatchObject({ name: 'Тёплый пол: Ванная', wet: true });
    expect((within(card).getByLabelText('Записать в группу') as HTMLSelectElement).value).toBe(nl.id);
    fireEvent.change(within(card).getByLabelText('Система'), { target: { value: 'cable' } });
    expect(card.textContent).toContain('шаг укладки');
    expect(d.querySelector('.ed-res')?.textContent).toContain('В группах щитка0из 1');
    fireEvent.click(within(card).getByRole('button', { name: 'Записать' }));
    expect(toastText()).toMatch(/^Записано в Г\d+: \d+ Вт/);
    fireEvent.change(within(card).getByLabelText('Система'), { target: { value: 'film' } });
    expect(card.querySelector('.notes.bad')?.textContent).toContain('Плёнку в ванной не применяют');
    const room = d.querySelectorAll<HTMLElement>('.fl-room')[1];
    change(byLabel(room, 'Название помещения'), 'Спальня');
    fireEvent.change(within(room).getByLabelText('Свободная площадь, м²'), { target: { value: '30' } });
    fireEvent.change(within(room).getByLabelText('Мощность, Вт/м²'), { target: { value: '220' } });
    expect(room.querySelector('.notes')?.textContent).toContain('через контактор');
    fireEvent.change(within(room).getByLabelText('Записать в группу'), { target: { value: nl.id } });
    click(room, 'Удалить помещение: Спальня');
    expect(stored().list[0].floor).toHaveLength(1);
    click(document, 'Вернуть');
    expect(stored().list[0].floor.map((x: { name: string }) => x.name)).toEqual(['Ванная', 'Спальня']);
    click(d, 'Удалить помещение: Спальня');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(within(box()).getByRole('button', { name: /^Тёплый пол ?, 1 помещение, \d+ Вт$/ })).toBeTruthy();
    extra('Тёплый пол');
    expect(document.getElementById('editor')).toHaveAccessibleName('Тёплый пол');
  });

  it('adds the floor work to the estimate only when there is heating', () => {
    const p = { ...newProject({ sample: false, cfg: defaultCfg(), lines: [mkLine('Розетки', 'socket', 5, [['Чайник', 2000, 1]])] }, 'Т'), floor: [{ ...newFloorRoom('kitchen'), area: 4 }] };
    localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
    render(<App />);
    click(document.querySelector('nav.tabs') as HTMLElement, /Смета/);
    const rep = dlg('Смета');
    expect(byLabel(rep, 'Количество: Монтаж тёплого пола с терморегулятором').placeholder).toBe('4');
  });
});

describe('weak current sheet', () => {
  it('collects points, shows equipment and checks, and adds works', () => {
    wide(false);
    render(<App />);
    extra('Слаботочка');
    const d = weakCard();
    expect(d.querySelector('.ed-empty')).not.toBeNull();
    expect(document.querySelector('.wrow')).toHaveClass('sel');
    click(d, 'Интернет');
    const rows = () => Array.from(d.querySelectorAll<HTMLElement>('.wk-row[role="listitem"]'));
    change(byLabel(rows()[0], 'Помещение'), 'Гостиная');
    change(byLabel(rows()[0], 'Количество'), '2');
    change(byLabel(rows()[0], 'Длина от щитка, м'), '15');
    click(d, 'ТВ');
    expect(byLabel(rows()[1], 'Помещение').value).toBe('Гостиная');
    change(byLabel(rows()[1], 'Длина от щитка, м'), '15');
    click(d, 'Камера');
    change(byLabel(rows()[2], 'Длина от щитка, м'), '100');
    fireEvent.change(byLabel(rows()[2], 'Что подключаем'), { target: { value: 'door' } });
    fireEvent.change(byLabel(rows()[2], 'Что подключаем'), { target: { value: 'cam' } });
    expect(d.querySelector('.ed-sub .pill')).toHaveClass('bad');
    expect(d.querySelector('.notes.bad')?.textContent).toContain('длиннее 90 м');
    change(byLabel(rows()[2], 'Длина от щитка, м'), '');
    expect(d.querySelector('.ed-sub .pill')).toHaveClass('warn');
    change(byLabel(rows()[2], 'Длина от щитка, м'), '20');
    expect(d.querySelector('.ed-sub .pill')).toHaveClass('ok');
    expect(d.querySelector('.ed-res')?.textContent).toContain('Точки4');
    edTab('Материалы');
    const spec = Array.from(d.querySelectorAll('.nc-spec li span')).map(s => s.textContent);
    expect(spec).toContain('Коммутатор 5 портов PoE');
    expect(spec).toContain('Розетка компьютерная RJ45 cat.5e');
    fireEvent.click(screen.getByLabelText('Оптический терминал провайдера в слаботочном щитке'));
    expect(stored().list[0].weak.ont).toBe(false);
    expect(d.querySelector('.nc-spec li small')?.textContent).not.toContain('оптический терминал');
    edTab('Точки');
    click(rows()[2], 'Удалить точку');
    expect(rows()).toHaveLength(2);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(within(box()).getByRole('button', { name: /^Слаботочка ?, 3 точки$/ })).toBeTruthy();
    click(document.querySelector('nav.tabs') as HTMLElement, /Смета/);
    const rep = dlg('Смета');
    expect(byLabel(rep, 'Количество: Установка слаботочной розетки').placeholder).toBe('3');
    expect(byLabel(rep, 'Количество: Прокладка слаботочного кабеля').placeholder).toBe('45');
  });

  it('hides weak current works when there are no points', () => {
    render(<App />);
    click(document.querySelector('nav.tabs') as HTMLElement, /Смета/);
    const rep = dlg('Смета');
    expect(rep.querySelector('[aria-label="Количество: Установка слаботочной розетки"]')).toBeNull();
    act(() => undefined);
  });
});

describe('report sections', () => {
  it('prints floor heating and weak current points', () => {
    const p = {
      ...sampleProject(),
      floor: [{ ...newFloorRoom('bath'), area: 3 }, { ...newFloorRoom('room', ''), area: 10 }, newFloorRoom('kitchen')],
      weak: { ont: false, pts: [{ id: 'a', room: 'Зал', kind: 'lan' as const, n: 2, len: 10 }, { id: 'b', room: '', kind: 'tv' as const, n: 3, len: '' }] }
    };
    render(<PrintDoc p={p} a={calcAll(p.lines, p.cfg, p)} />);
    const t = (document.querySelector('.printdoc') as HTMLElement).textContent ?? '';
    expect(t).toContain('Тёплый пол');
    expect(t).toContain('Комната');
    expect(t).toContain('Инфракрасная плёнка 150 Вт/м², ширина 0,5 м, 20 м');
    expect(t).toContain('экраном, присоединённым к PE');
    expect(t).toContain('Терморегулятор с датчиком температуры пола, 16 А');
    expect(t).toContain('Теплоотражающая подложка под плёнку');
    expect(t).toContain('Слаботочные сети');
    expect(t).toContain('в щитке роутер, делитель TV на 3 выхода');
    expect(t).toContain('Розетка компьютерная RJ45 cat.5e');
  });

  it('skips the sections without data and mentions the terminal and switch', () => {
    const p = { ...sampleProject(), weak: { ont: true, pts: [{ id: 'a', room: 'Зал', kind: 'cam' as const, n: 1, len: 10 }] } };
    render(<PrintDoc p={p} a={calcAll(p.lines, p.cfg, p)} />);
    const t = (document.querySelector('.printdoc') as HTMLElement).textContent ?? '';
    expect(t).not.toContain('Каждое помещение с отдельным терморегулятором');
    expect(t).toContain('оптический терминал провайдера и роутер, коммутатор на 5 портов с PoE');
  });
});

describe('arc fault devices in the interface', () => {
  it('turns on from the network sheet and shows on the board, list and report', () => {
    wide(true);
    render(<App />);
    openNetwork();
    const d = netCard();
    fireEvent.click(d.querySelector('input[name="afdd"][value="sock"]') as HTMLInputElement);
    expect(stored().list[0].cfg.afdd).toBe('sock');
    fireEvent.keyDown(document, { key: 'Escape' });
    const arcs = document.querySelectorAll('.rail .dev.arc');
    expect(arcs.length).toBeGreaterThan(0);
    expect(arcs[0].querySelector('.f-arct')?.textContent).toBe('ДП');
    openNetwork();
    fireEvent.click(netCard().querySelector('input[name="afdd"][value="all"]') as HTMLInputElement);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(stored().list[0].cfg.afdd).toBe('all');
  });

  it('prints the arc fault protection in the report', () => {
    const p = { ...sampleProject(), cfg: { ...sampleProject().cfg, afdd: 'all' } };
    render(<PrintDoc p={p} a={calcAll(p.lines, p.cfg)} />);
    const t = (document.querySelector('.printdoc') as HTMLElement).textContent ?? '';
    expect(t).toContain('УЗДП на однофазные группы');
    const q = { ...sampleProject(), cfg: { ...sampleProject().cfg, afdd: 'sock' } };
    render(<PrintDoc p={q} a={calcAll(q.lines, q.cfg)} />);
    expect(document.querySelectorAll('.printdoc')[1].textContent).toContain('УЗДП на розеточные группы');
  });
});
