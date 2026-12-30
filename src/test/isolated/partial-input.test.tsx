import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../core/flags', async real => ({ ...await real<object>(), PWA_ENABLED: false }));
vi.mock('../../ui/photoScale', () => ({ PHOTO_MAX_SIDE: 1280, scalePhoto: async () => new Blob(['x'], { type: 'image/jpeg' }) }));
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import { startPart } from '../../core/partedit';
import type { PartStart } from '../../core/partedit';
import type { Project } from '../../core/types';
import { KEY } from '../../store/storage';
import { currentToast, dismissToast } from '../../ui/toast';
import { btn, click, dlg, drawer, openProjects, toastText, wide } from '../ui/util';
import { stored } from '../stored';
import { sample } from '../demo';

vi.setConfig({ testTimeout: 20000 });
beforeEach(() => { dismissToast(); wide(true); });

const saved = (): Project => {
  const s = stored();
  return s.list.find(x => x.id === s.cur) as Project;
};
const openPart = async (at: PartStart = { scen: 'room', room: 'Кухня' }) => {
  const p = newProject({ ...blank(), part: startPart(at) }, 'Кухня');
  localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
  render(<App />);
  return waitFor(() => { const m = document.querySelector<HTMLElement>('main.pw'); if (!m) throw new Error('wait'); return m; }, { timeout: 5000 });
};
const last = <T,>(list: T[] | undefined): T | undefined => list?.[list.length - 1];
const room = (name: string) => screen.getByRole('region', { name });
const tab = (name: string) => click(screen.getByRole('navigation', { name: 'Разделы' }), name);
const undo = () => act(() => { currentToast()?.run?.(); });

describe('новый частичный проект', () => {
  const start = async () => {
    const p = newProject(sample(), 'Моя квартира');
    localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
    render(<App />);
    openProjects();
    click(dlg('Проекты'), /Новый проект/);
    fireEvent.click(await screen.findByRole('radio', { name: 'Частичные работы' }));
    return dlg('Новый проект');
  };

  it('создаётся по сценарию с фото и открывает черновик комнаты', async () => {
    const d = await start();
    fireEvent.click(within(d).getByRole('radio', { name: /Доделать за другим/ }));
    fireEvent.click(within(d).getByRole('button', { name: 'Ванная' }));
    await act(async () => { fireEvent.change(within(d).getByTestId('pw-start-room'), { target: { files: [new File(['a'], 'a.jpg', { type: 'image/jpeg' })] } }); });
    await within(d).findByText('Снято: 1');
    click(d, 'Собрать черновик');
    await screen.findByRole('region', { name: 'Ванная' }, { timeout: 5000 });
    const p = saved();
    expect(p.part?.scen).toBe('finish');
    expect(p.lines).toEqual([]);
    expect(p.photos).toHaveLength(1);
    expect(within(room('Ванная')).getByRole('button', { name: /^Фото 1/ })).toBeTruthy();
  });

  it('«С нуля» остаётся прежним', async () => {
    const d = await start();
    fireEvent.click(within(d).getByRole('radio', { name: 'С нуля' }));
    expect(within(d).getByRole('radio', { name: /По фото или описанию/ })).toBeTruthy();
  });
});

describe('работы', () => {
  it('черновик подтверждается, вся кухня меняется одним действием и возвращается', async () => {
    const main = await openPart();
    expect(within(room('Кухня')).getAllByText('черновик')).toHaveLength(3);
    click(main, 'Подтвердить точки');
    expect(within(room('Кухня')).queryAllByText('черновик')).toHaveLength(0);
    click(room('Кухня'), 'Заменить всё');
    const d = dlg('Кухня: что делаем');
    expect(d.textContent).toContain('Линии: 2. Точки: 6');
    click(d, 'Заменить всё');
    expect(saved().part?.lines.map(l => l.act)).toEqual(['swap', 'swap']);
    undo();
    expect(saved().part?.lines.map(l => l.act)).toEqual(['keep', 'keep']);
    expect(saved().part?.points.every(q => q.sure === 'yes')).toBe(true);
  });

  it('карточка линии записывает осмотр и показывает проверку', async () => {
    await openPart({ scen: 'add', room: 'Спальня' });
    click(room('Спальня'), /^\|01Розетки/);
    const d = dlg('Линия 01');
    fireEvent.click(within(d).getByRole('radio', { name: 'Алюминий' }));
    click(d, '2,5');
    click(d, 'Нет');
    click(d, 'C16');
    const part = saved().part;
    expect(part?.lines[0]).toMatchObject({ sure: 'yes', cable: { metal: 'al', sec: 2.5, pe: 'no' } });
    expect(part?.devs.find(x => x.line === part.lines[0].id)).toMatchObject({ In: 16, sure: 'yes' });
    expect(within(d).getByRole('heading', { name: 'Проверка линии' })).toBeTruthy();
    click(d, 'Удалить линию');
    expect(saved().part?.lines).toHaveLength(0);
    undo();
    expect(saved().part?.lines).toHaveLength(1);
  });

  it('прибор добавляет свою линию и вывод', async () => {
    await openPart();
    click(room('Кухня'), 'Добавить прибор с отдельной линией');
    fireEvent.click(await screen.findByRole('menuitem', { name: /Варочная панель/ }));
    const part = saved().part;
    expect(last(part?.lines)).toMatchObject({ name: 'Варочная панель', act: 'new', type: 'power' });
    expect(last(part?.points)).toMatchObject({ k: 'o', act: 'new', line: last(part?.lines)?.id });
  });

  it('точки ставятся на фото, а после удаления фото остаются в списке', async () => {
    await openPart();
    const r = room('Кухня');
    await act(async () => { fireEvent.change(within(r).getByTestId('pw-room-shot'), { target: { files: [new File(['a'], 'a.jpg', { type: 'image/jpeg' })] } }); });
    fireEvent.click(await within(r).findByRole('button', { name: /^Фото 1/ }));
    const d = dlg('Точки на фото: Кухня');
    click(d, 'Поставить точку на фото');
    expect(within(d).getByRole('button', { name: 'Точка 1: Розетка, Остаётся' })).toBeTruthy();
    expect(last(saved().part?.points)).toMatchObject({ x: 500, y: 500, k: 's' });
    click(d, 'Удалить фото');
    expect(saved().photos).toHaveLength(0);
    expect(saved().part?.points).toHaveLength(4);
    expect(last(saved().part?.points)?.photo).toBeUndefined();
  });

  it('неверное число не записывается и объясняется', async () => {
    await openPart({ scen: 'power', load: 'Водонагреватель' });
    click(room('Без помещения'), /Водонагреватель/);
    const len = within(dlg('Линия 01')).getByLabelText(/Длина нового кабеля/);
    fireEvent.change(len, { target: { value: '12,5' } });
    expect(saved().part?.lines[0].len).toBe(12.5);
    fireEvent.change(len, { target: { value: '9999' } });
    expect(len.getAttribute('aria-invalid')).toBe('true');
    expect(saved().part?.lines[0].len).toBe(12.5);
  });
});

describe('щиток', () => {
  it('автоматы вписываются кнопками и сразу получают линию', async () => {
    const main = await openPart({ scen: 'panel' });
    click(main, 'Вписать автоматы щитка');
    fireEvent.click(within(screen.getByRole('group', { name: 'Вводной автомат, А' })).getByRole('button', { name: '25' }));
    click(main, 'Добавить автомат C16');
    click(screen.getByRole('region', { name: 'Куда идёт автомат' }), 'Розетки');
    click(main, 'Добавить автомат, номинал неизвестен');
    click(screen.getByRole('region', { name: 'Куда идёт автомат' }), 'Не знаю');
    const part = saved().part;
    expect(part?.devs.map(x => x.In)).toEqual([25, 16, undefined]);
    expect(part?.devs[1].line).toBe(part?.lines[0].id);
    expect(screen.getByRole('list', { name: 'Аппараты сейчас' }).children).toHaveLength(3);
    fireEvent.click(screen.getByRole('radio', { name: 'После' }));
    expect(screen.getByRole('list', { name: 'Аппараты после работ' })).toBeTruthy();
  });

  it('аппарат правится и удаляется с возвратом', async () => {
    await openPart();
    tab('Щиток');
    const rail = screen.getByRole('list', { name: 'Аппараты сейчас' });
    fireEvent.click(within(rail).getAllByRole('button')[0]);
    const d = dlg('Аппарат');
    click(d, '40');
    expect(saved().part?.devs[0]).toMatchObject({ kind: 'in', In: 40, sure: 'yes' });
    click(d, 'Удалить аппарат');
    expect(saved().part?.devs).toHaveLength(0);
    undo();
    expect(saved().part?.devs).toHaveLength(1);
  });
});

it('частичный проект расширяется до полного отдельным проектом', async () => {
  await openPart();
  fireEvent.click(document.querySelector('.pj-btn') as HTMLElement);
  await waitFor(() => btn(drawer(), 'Расширить до полного'));
  click(drawer(), 'Расширить до полного');
  await waitFor(() => expect(toastText()).toContain('Создан полный проект'), { timeout: 5000 });
  expect(stored().order).toHaveLength(2);
  const p = saved();
  expect(p.part).toBeUndefined();
  expect(p.lines.map(l => l.have)).toEqual([['cab'], ['cab']]);
  await screen.findByText('Параметры сети');
});

it('подсказка исправляется одним нажатием, вариант выбирается и попадает в смету', async () => {
  await openPart();
  const main = document.getElementById('part') as HTMLElement;
  fireEvent.click(within(main).getByRole('button', { name: 'Подтвердить точки' }));
  fireEvent.click(await screen.findByRole('button', { name: /^01/ }));
  const card = await screen.findByRole('dialog', { name: /Линия 01/ });
  fireEvent.click(within(within(card).getByRole('group', { name: 'Жилы' })).getByRole('radio', { name: 'Алюминий' }));
  fireEvent.click(within(within(card).getByRole('group', { name: 'Сечение, мм²' })).getByRole('button', { name: '2,5' }));
  fireEvent.click(within(within(card).getByRole('group', { name: 'Автомат линии в щитке' })).getByRole('button', { name: 'C25' }));
  fireEvent.click(within(card).getByRole('button', { name: 'Готово' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Поставить C16' }));
  expect(saved().part?.devs.find(d => d.line)).toMatchObject({ act: 'swap', to: { In: 16 } });
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Разделы' })).getByRole('button', { name: 'Решение' }));
  const table = await screen.findByRole('region', { name: 'Сравнение вариантов' });
  fireEvent.click(within(table).getByRole('button', { name: /С запасом/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Выбрать «С запасом»' }));
  expect(saved().part?.tier).toBe('max');
  expect(saved().part?.devs.map(d => d.kind)).toEqual(expect.arrayContaining(['vr', 'spd']));
  expect(screen.queryByRole('button', { name: 'Выбрать «С запасом»' })).toBeNull();
  expect(screen.getByRole('region', { name: 'Материалы' }).textContent).toContain('Реле контроля напряжения');
  fireEvent.click(within(table).getByRole('button', { name: /Минимум/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Выбрать «Минимум»' }));
  expect(saved().part?.devs.some(d => d.kind === 'vr')).toBe(false);
  expect(saved().part?.devs.find(d => d.line)).toMatchObject({ act: 'swap' });
});
