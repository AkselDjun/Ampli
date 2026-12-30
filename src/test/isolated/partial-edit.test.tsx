import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../core/flags', async real => ({ ...await real<object>(), PWA_ENABLED: false }));
vi.mock('../../ui/photoScale', () => ({ PHOTO_MAX_SIDE: 1280, scalePhoto: async (f: File) => { if (f.name === 'big.jpg') throw new Error('too large'); if (f.name === 'bad.jpg') throw new Error('decode'); return new Blob(['x'], { type: 'image/jpeg' }); } }));
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import { startPart } from '../../core/partedit';
import type { PartStart } from '../../core/partedit';
import type { Part } from '../../core/partdata';
import type { Project } from '../../core/types';
import { KEY } from '../../store/storage';
import { currentToast, dismissToast } from '../../ui/toast';
import { click, dlg, toastText, wide } from '../ui/util';
import { stored } from '../stored';

vi.setConfig({ testTimeout: 20000 });
beforeEach(() => { dismissToast(); wide(true); });

const saved = (): Project & { part: Part } => {
  const s = stored();
  return s.list.find(x => x.id === s.cur) as Project & { part: Part };
};
const open = async (at: PartStart = { scen: 'room', room: 'Кухня' }) => {
  const p = newProject({ ...blank(), part: startPart(at) }, 'Кухня');
  localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
  render(<App />);
  return waitFor(() => { const m = document.querySelector<HTMLElement>('main.pw'); if (!m) throw new Error('wait'); return m; }, { timeout: 5000 });
};
const room = (name: string) => screen.getByRole('region', { name });
const tab = (name: string) => click(screen.getByRole('navigation', { name: 'Разделы' }), name);
const choice = (root: HTMLElement, name: string | RegExp) => within(root).queryByRole('radio', { name }) ?? within(root).getByRole('button', { name });
const pick = (root: HTMLElement, group: string, name: string | RegExp) => fireEvent.click(choice(within(root).getByRole('group', { name: group }), name));
const status = async (root: HTMLElement, of: RegExp, name: RegExp) => {
  fireEvent.click(within(root).getByRole('button', { name: of }));
  fireEvent.click(await screen.findByRole('menuitem', { name }));
};

describe('аппарат', () => {
  it('УЗО получает уставку и линии, которые защищает, а линию можно убрать', async () => {
    await open();
    tab('Щиток');
    fireEvent.click(screen.getByRole('button', { name: 'УЗО и другое, добавить' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'УЗО' }));
    const d = dlg('Аппарат');
    pick(d, 'Номинал, А', '40');
    pick(d, 'Утечка, мА', '10');
    pick(d, 'Какие линии защищает', /Розетки/);
    pick(d, 'Какие линии защищает', /Свет/);
    pick(d, 'Какие линии защищает', /Свет/);
    const { part } = saved();
    expect(part.devs.find(x => x.kind === 'rcd')).toMatchObject({ In: 40, ma: 10, lines: [part.lines[0].id] });
  });

  it('автомат становится дифавтоматом, меняет кривую и линию, а вид без номинала линию теряет', async () => {
    const main = await open();
    tab('Щиток');
    click(main, 'Добавить автомат C16');
    click(screen.getByRole('region', { name: 'Куда идёт автомат' }), /Розетки/);
    const rail = screen.getByRole('list', { name: 'Аппараты сейчас' });
    const list = within(rail).getAllByRole('button');
    fireEvent.click(list[list.length - 1]);
    const d = dlg('Аппарат');
    const it = () => saved().part.devs.find(x => x.kind !== 'in');
    pick(d, 'Вид', 'Дифавтомат');
    pick(d, 'Кривая', 'B');
    expect(it()).toMatchObject({ kind: 'rcbo', ma: 30, curve: 'B', line: saved().part.lines[0].id });
    pick(d, 'Какая линия', /Свет/);
    expect(it()?.line).toBe(saved().part.lines[1].id);
    pick(d, 'Какая линия', 'Не знаю');
    pick(d, 'Кривая', 'Не знаю');
    pick(d, 'Откуда знаете', 'Со слов');
    expect(it()).toMatchObject({ sure: 'maybe' });
    expect(it()?.line).toBeUndefined();
    expect(it()?.curve).toBeUndefined();
    await status(d, /Остаётся/, /Демонтаж/);
    expect(it()?.act).toBe('off');
    pick(d, 'Вид', /Реле/);
    expect(it()?.ma).toBeUndefined();
    expect(within(d).queryByRole('group', { name: 'Номинал, А' })).toBeNull();
  });
});

describe('щиток и сеть', () => {
  it('корпус, фазы и кабель ввода записываются', async () => {
    const main = await open({ scen: 'panel' });
    tab('Щиток');
    pick(main, 'Мест в корпусе', '12');
    expect(saved().part.panel).toMatchObject({ box: 12, sure: 'yes' });
    pick(main, 'Какой щиток', 'Пробки');
    expect(within(main).queryByRole('group', { name: 'Мест в корпусе' })).toBeNull();
    const swap = within(main).getByRole('checkbox', { name: 'Заменить корпус щитка' });
    const was = (swap as HTMLInputElement).checked;
    fireEvent.click(swap);
    expect(!!saved().part.panel.swap).toBe(!was);
    click(main, 'Ввод и сеть');
    pick(main, 'Фазы', 'Три');
    pick(main, 'Кабель ввода', 'Алюминий');
    pick(main, 'Сечение ввода, мм²', '10');
    pick(main, 'Новый кабель', 'Открыто');
    pick(main, 'Стены', 'Бетон, монолит');
    expect(saved().part.net).toMatchObject({ supply: 3, metal: 'al', sec: 10, method: 'open', walls: 'concrete', sure: 'yes' });
    pick(main, 'Кабель ввода', 'Не знаю');
    expect(saved().part.net.sure).toBe('no');
  });

  it('у ряда номиналов есть другие значения, а линию можно создать прямо из вопроса', async () => {
    const main = await open({ scen: 'panel' });
    tab('Щиток');
    fireEvent.click(screen.getByRole('button', { name: 'Добавить другой номинал' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'C32' }));
    click(screen.getByRole('region', { name: 'Куда идёт автомат' }), 'Прибор');
    click(main, 'Добавить автомат C10');
    click(screen.getByRole('region', { name: 'Куда идёт автомат' }), 'Свет');
    const { part } = saved();
    expect(part.lines.map(l => l.type)).toEqual(['power', 'light']);
    expect(part.devs.filter(d => d.line).map(d => d.In)).toEqual([32, 10]);
  });
});

describe('комната', () => {
  it('снять всё и «остальное не трогать»', async () => {
    const main = await open();
    click(main, 'Подтвердить точки');
    click(room('Кухня'), 'Заменить всё');
    const d = dlg('Кухня: что делаем');
    fireEvent.click(within(d).getByRole('radio', { name: /Снять всё/ }));
    expect(within(d).getByRole('status').textContent).toContain('Изменится');
    click(d, 'Снять всё');
    expect(saved().part.lines.map(l => l.act)).toEqual(['off', 'off']);
    expect(saved().part.points.every(q => q.act === 'off')).toBe(true);
  });

  it('точка на фото ставится выбранной кистью, меняется и удаляется', async () => {
    await open();
    const r = room('Кухня');
    await act(async () => { fireEvent.change(within(r).getByTestId('pw-room-shot'), { target: { files: [new File(['a'], 'a.jpg', { type: 'image/jpeg' })] } }); });
    fireEvent.click(await within(r).findByRole('button', { name: /^Фото 1/ }));
    const d = dlg('Точки на фото: Кухня');
    click(d, 'Изменить');
    pick(d, 'Что ставим', 'Выключатель');
    pick(d, 'Статус', /Новое/);
    pick(d, 'Линия', /Свет/);
    const hit = within(d).getByRole('button', { name: 'Поставить точку на фото' });
    hit.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => '' });
    fireEvent.click(hit, { detail: 1, clientX: 50, clientY: 80 });
    const it = () => saved().part.points.find(q => q.photo);
    expect(it()).toMatchObject({ x: 250, y: 800, k: 'w', act: 'new', line: saved().part.lines[1].id });
    click(d, 'Свернуть');
    fireEvent.click(within(d).getByRole('button', { name: 'Точка 1: Выключатель, Новое' }));
    pick(d, 'Что это', 'Светильник');
    pick(d, 'Статус', /Перенос/);
    pick(d, 'Линия', 'Не знаю');
    expect(it()).toMatchObject({ k: 'l', act: 'move' });
    expect(it()?.line).toBeUndefined();
    click(d, 'Удалить точку');
    expect(it()).toBeUndefined();
  });

  it('негодный снимок объясняется и в проект не попадает', async () => {
    await open();
    const input = within(room('Кухня')).getByTestId('pw-room-shot');
    await act(async () => { fireEvent.change(input, { target: { files: [new File(['a'], 'big.jpg', { type: 'image/jpeg' })] } }); });
    await waitFor(() => expect(toastText()).toContain('больше 30 МБ'));
    await act(async () => { fireEvent.change(input, { target: { files: [new File(['a'], 'bad.jpg', { type: 'image/jpeg' })] } }); });
    await waitFor(() => expect(toastText()).toContain('Не получилось открыть снимок'));
    expect(saved().photos ?? []).toHaveLength(0);
  });
});

describe('линия', () => {
  it('приборы, помещение и редкий номинал правятся в карточке', async () => {
    await open({ scen: 'add', room: 'Спальня' });
    fireEvent.click(room('Спальня').querySelector('.pw-ln') as HTMLElement);
    const d = dlg('Линия 01');
    fireEvent.change(within(d).getByLabelText('Название'), { target: { value: 'Розетки у окна' } });
    fireEvent.change(within(d).getByLabelText('Помещение'), { target: { value: 'Гостиная' } });
    pick(d, 'Тип линии', /Силовая/);
    pick(d, 'Откуда знаете', 'Не знаю');
    pick(d, 'Жилы', 'Медь');
    pick(d, 'Автомат линии в щитке', 'Другой');
    pick(d, 'Автомат линии в щитке', 'C50');
    fireEvent.click(within(d).getByRole('checkbox', { name: /Следы нагрева/ }));
    const l = saved().part.lines[0];
    expect(l).toMatchObject({ name: 'Розетки у окна', zone: 'Гостиная', type: 'power', cable: { metal: 'cu', bad: true } });
    expect(saved().part.devs.find(x => x.line === l.id)?.In).toBe(50);
    pick(d, 'Автомат линии в щитке', 'Не знаю');
    expect(saved().part.devs.find(x => x.line === l.id)?.In).toBeUndefined();
    const chips = within(within(d).getByRole('region', { name: 'Приборы' })).getAllByRole('button').filter(b => b.className.includes('chip'));
    fireEvent.click(chips[0]);
    expect(saved().part.lines[0].apps).toHaveLength(1);
    fireEvent.change(within(d).getByLabelText('Название прибора 1'), { target: { value: 'Обогреватель' } });
    fireEvent.change(within(d).getByLabelText('Мощность, Вт: Обогреватель'), { target: { value: '2000' } });
    click(d, 'Обогреватель: добавится');
    expect(saved().part.lines[0].apps[0]).toMatchObject({ name: 'Обогреватель', w: 2000, was: true });
    click(d, 'Убрать прибор: Обогреватель');
    expect(saved().part.lines[0].apps).toHaveLength(0);
  });
});

describe('решение', () => {
  it('непредвиденная работа входит в сумму и возвращается после удаления', async () => {
    const main = await open({ scen: 'power', load: 'Водонагреватель' });
    click(room('Без помещения'), /Водонагреватель/);
    fireEvent.change(within(dlg('Линия 01')).getByLabelText(/Длина нового кабеля/), { target: { value: '12' } });
    click(dlg('Линия 01'), 'Готово');
    tab('Решение');
    await screen.findByRole('region', { name: 'Сравнение вариантов' });
    click(main, 'Работа');
    fireEvent.change(within(main).getByLabelText('Работа 1'), { target: { value: 'Снять плитку' } });
    const price = within(main).getByLabelText('Цена: Снять плитку');
    fireEvent.change(price, { target: { value: '100' } });
    fireEvent.blur(price);
    expect(saved().extras).toMatchObject([{ name: 'Снять плитку', price: 100 }]);
    expect(within(main).getByRole('heading', { name: 'Непредвиденное' })).toBeTruthy();
    click(main, 'Удалить: Снять плитку');
    expect(saved().extras ?? []).toHaveLength(0);
    act(() => { currentToast()?.run?.(); });
    expect(saved().extras).toHaveLength(1);
  });

  it('после правки выбранный вариант предлагает пересчёт', async () => {
    const main = await open({ scen: 'power', load: 'Водонагреватель' });
    tab('Решение');
    await screen.findByRole('region', { name: 'Сравнение вариантов' });
    click(main, 'Выбрать «Оптимально»');
    expect(saved().part.tier).toBe('opt');
    tab('Щиток');
    click(main, 'Добавить автомат C25');
    click(screen.getByRole('region', { name: 'Куда идёт автомат' }), 'Розетки');
    tab('Работы');
    fireEvent.click(within(main).getAllByRole('button').find(b => /Розетки/.test(b.textContent ?? '') && b.className.includes('pw-ln')) as HTMLElement);
    const d = dlg('Линия 02');
    pick(d, 'Жилы', 'Алюминий');
    pick(d, 'Сечение, мм²', '2,5');
    click(d, 'Готово');
    tab('Решение');
    click(main, 'Пересчитать');
    expect(within(main).queryByRole('button', { name: 'Пересчитать' })).toBeNull();
    expect(saved().part.devs.find(x => x.In === 25)).toMatchObject({ act: 'swap', auto: true });
  });
});
