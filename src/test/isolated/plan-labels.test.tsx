import { useLayoutEffect, useReducer } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { FloorPlan } from '../../ui/floorplan/FloorPlan';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { roomLine } from '../../core/templates';
import type { Project } from '../../core/types';
import type { PlanLevel } from '../../core/planpoints';
import type { Rect } from '../../core/roomplan';
import { blankLevel } from '../../core/floorplan';
import { rectAt } from '../../core/roomplan';
import type { State } from '../../store/reducer';
import { reducer } from '../../store/reducer';
import { currentToast, dismissToast, toast } from '../../ui/toast';
import { change, toastText } from '../ui/util';
import { sample } from '../demo';

const io = vi.hoisted(() => ({ read: vi.fn(), stop: vi.fn(), room: vi.fn() }));
vi.mock('../../ui/floorplan/roomLabels', () => ({ readRoomNames: io.read, stopReading: io.stop, seedLabels: vi.fn() }));
vi.mock('../../ui/floorplan/wallSearch', () => ({ searchRoom: io.room, searchGap: vi.fn(), searchSkew: vi.fn().mockResolvedValue(0) }));
vi.mock('../../ui/floorplan/usePlanImage', () => ({ usePlanImage: (id?: string) => ({ url: id ? 'blob:' + id : '', lost: false }) }));

const A: Rect = [100, 100, 400, 400];
const B: Rect = [500, 100, 800, 400];

let last: Project;
const nop = () => undefined;

function Host({ p, open }: { p: Project; open: boolean }) {
  const [s, dispatch] = useReducer(reducer, { list: [p], cur: p.id, sel: p.lines[0].id } as unknown as State);
  const now = s.list[0];
  useLayoutEffect(() => { last = now; }, [now]);
  return <FloorPlan open={open} onClose={nop} p={now} a={calcAll(now.lines, now.cfg)} sel={s.sel} dispatch={dispatch} onPrint={nop} />;
}

const level = (more: Partial<PlanLevel> = {}): PlanLevel => ({ ...blankLevel('lv', 'Квартира', 10, 10), img: 'shot', ...more });
const start = (...levels: PlanLevel[]) => {
  const lines = [roomLine('Свет', 'light', 9, 'Комнаты', [['Люстра', 60, 1]])];
  const p: Project = { ...newProject({ ...sample(), lines }, 'Кирова 5'), lines, plan: { levels } };
  const view = render(<Host p={p} open />);
  fireEvent.click(screen.getByRole('radio', { name: 'Стены' }));
  return { ...view, close: () => view.rerender(<Host p={p} open={false} />) };
};
const stage = (): HTMLElement => document.querySelector('.pl-stage') as HTMLElement;
const outline = async (r: Rect) => {
  io.room.mockResolvedValueOnce(rectAt(r));
  const [x, y] = [120 + ((r[0] + r[2]) / 2000) * 560, 20 + ((r[1] + r[3]) / 2000) * 560];
  await act(async () => {
    fireEvent.pointerDown(stage(), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y });
    fireEvent.pointerUp(stage(), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y });
  });
};
const later = () => {
  let ok: (v: string[]) => void = nop;
  io.read.mockReturnValueOnce(new Promise<string[]>(r => { ok = r; }));
  return (v: string[]) => act(async () => ok(v));
};
const names = (i = 0) => last.plan?.levels[i].rooms?.map(r => r.name);
const box = () => within(screen.getByRole('region', { name: 'Выбранное помещение' }));
const list = () => within(screen.getByRole('region', { name: 'Помещения на плане' }));
const two = (a = 'Помещение 1', b = 'Помещение 2') => [{ id: 'a', name: a, at: rectAt(A) }, { id: 'b', name: b, at: rectAt(B) }];
const online = (on: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(on);

beforeEach(() => {
  io.read.mockReset().mockResolvedValue([]);
  io.stop.mockReset();
  io.room.mockReset();
  const t = currentToast();
  if (t) dismissToast(t.id);
});
afterEach(() => { vi.restoreAllMocks(); });

describe('название комнаты со снимка', () => {
  it('читает подпись после обводки и называет комнату', async () => {
    start(level());
    const done = later();
    await outline(A);
    expect(io.read).toHaveBeenCalledWith('shot', rectAt(A));
    expect(names()).toEqual(['Помещение 1']);
    expect(box().getByText('Читаем подпись на снимке…')).toBeInTheDocument();
    await done(['Кухня']);
    expect(names()).toEqual(['Кухня']);
    expect(box().getByText('Название прочитано со снимка.')).toBeInTheDocument();
  });

  it('второй комнате с той же подписью даёт номер', async () => {
    start(level({ rooms: [{ id: 'a', name: 'Спальня', at: rectAt(A) }] }));
    io.read.mockResolvedValueOnce(['Спальня']);
    await outline(B);
    expect(names()).toEqual(['Спальня', 'Спальня 2']);
    expect(box().getByText('Название прочитано со снимка.')).toBeInTheDocument();
  });

  it('не трогает название, вписанное, пока подпись читалась, и предлагает взять со снимка', async () => {
    start(level());
    const done = later();
    await outline(A);
    change(screen.getByLabelText('Название'), 'Столовая');
    await done(['Кухня']);
    expect(names()).toEqual(['Столовая']);
    fireEvent.click(box().getByRole('button', { name: 'Взять со снимка: Кухня' }));
    expect(names()).toEqual(['Кухня']);
    expect(box().queryByRole('button', { name: /Взять со снимка/ })).toBeNull();
  });

  it('не подменяет название под курсором', async () => {
    start(level());
    const done = later();
    await outline(A);
    screen.getByLabelText('Название').focus();
    await done(['Кухня']);
    expect(names()).toEqual(['Помещение 1']);
    expect(box().getByRole('button', { name: 'Взять со снимка: Кухня' })).toBeInTheDocument();
  });

  it('при двух подписях даёт выбрать', async () => {
    start(level());
    io.read.mockResolvedValueOnce(['Ванная', 'Туалет']);
    await outline(A);
    expect(names()).toEqual(['Помещение 1']);
    fireEvent.click(box().getByRole('button', { name: 'Взять со снимка: Туалет' }));
    expect(names()).toEqual(['Туалет']);
  });

  it('называет комнату на своём этаже, даже если открыт другой', async () => {
    start(level(), { ...blankLevel('up', '2 этаж', 10, 10), img: 'top' });
    const done = later();
    await outline(A);
    fireEvent.click(screen.getByRole('button', { name: '2 этаж' }));
    await done(['Кухня']);
    expect(names()).toEqual(['Кухня']);
  });

  it('не убирает чужую кнопку «Вернуть»', async () => {
    start(level());
    const done = later();
    await outline(A);
    act(() => toast('Группа удалена', { label: 'Вернуть', run: nop }));
    await done(['Кухня']);
    expect(names()).toEqual(['Кухня']);
    expect(toastText()).toContain('Группа удалена');
  });

  it('на чистом листе не читает', async () => {
    const { img: _img, ...blank } = level();
    void _img;
    start(blank);
    await outline(A);
    expect(names()).toEqual(['Помещение 1']);
    expect(io.read).not.toHaveBeenCalled();
    expect(list().queryByRole('button', { name: 'Подписать по снимку' })).toBeNull();
  });

  it('без подписи внутри просит вписать, а после правки стен даёт прочитать снова', async () => {
    start(level());
    await outline(A);
    expect(box().getByText(/Подписи внутри нет/)).toBeInTheDocument();
    expect(list().queryByRole('button', { name: 'Подписать по снимку' })).toBeNull();
    change(screen.getByLabelText('Ширина, м'), '3,5');
    io.read.mockResolvedValueOnce(['Гардеробная']);
    await act(async () => { fireEvent.click(list().getByRole('button', { name: 'Подписать по снимку' })); });
    expect(names()).toEqual(['Гардеробная']);
  });

  it('контур по углам с дробными координатами тоже считается прочитанным', async () => {
    start(level());
    fireEvent.click(screen.getByRole('radio', { name: 'По углам' }));
    for (const [x, y] of [[201, 101], [401, 133], [373, 401], [201, 377], [201, 101]]) {
      await act(async () => {
        fireEvent.pointerDown(stage(), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y });
        fireEvent.pointerUp(stage(), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y });
      });
    }
    expect(names()).toEqual(['Помещение 1']);
    expect(io.read).toHaveBeenCalledTimes(1);
    expect(box().getByText(/Подписи внутри нет/)).toBeInTheDocument();
    expect(list().queryByRole('button', { name: 'Подписать по снимку' })).toBeNull();
  });

  it('без связи ждёт и дочитывает сама, при сбое даёт повторить', async () => {
    const net = online(false);
    start(level());
    io.read.mockRejectedValueOnce(new Error('x'));
    await outline(A);
    expect(box().getByText(/Подпись прочитаем, когда связь появится/)).toBeInTheDocument();
    net.mockReturnValue(true);
    io.read.mockRejectedValueOnce(new Error('x'));
    await act(async () => { window.dispatchEvent(new Event('online')); });
    expect(box().getByText(/Подпись не прочиталась/)).toBeInTheDocument();
    io.read.mockResolvedValueOnce(['Кухня']);
    await act(async () => { fireEvent.click(list().getByRole('button', { name: 'Подписать по снимку' })); });
    expect(names()).toEqual(['Кухня']);
  });

  it('открывает комнату из чужого файла с любым номером', () => {
    start(level({ rooms: [{ id: 'constructor', name: 'Кухня', at: rectAt(A) }, { id: '__proto__', name: 'Зал', at: rectAt(B) }] }));
    for (const name of ['Кухня', 'Зал']) {
      fireEvent.click(list().getByRole('button', { name: new RegExp('^' + name) }));
      expect(box().getByLabelText('Название')).toHaveValue(name);
    }
  });

  it('закрытый план прекращает чтение', async () => {
    const { close } = start(level());
    const done = later();
    await outline(A);
    close();
    expect(io.stop).toHaveBeenCalled();
    await done([]);
    expect(names()).toEqual(['Помещение 1']);
  });
});

describe('подписать все комнаты', () => {
  it('называет только комнаты без своего названия и возвращает одним нажатием', async () => {
    start(level({ rooms: [...two(), { id: 'c', name: 'Моя', at: rectAt([100, 500, 400, 800]) }] }));
    io.read.mockResolvedValueOnce(['Кухня']).mockResolvedValueOnce(['Спальня']);
    await act(async () => { fireEvent.click(list().getByRole('button', { name: 'Подписать по снимку' })); });
    expect(io.read).toHaveBeenCalledTimes(2);
    expect(names()).toEqual(['Кухня', 'Спальня', 'Моя']);
    expect(toastText()).toContain('Названия взяты со снимка: 2');
    act(() => currentToast()?.run?.());
    expect(names()).toEqual(['Помещение 1', 'Помещение 2', 'Моя']);
  });

  it('говорит, если подписей нет, и не прячет ошибку чтения', async () => {
    start(level({ rooms: two() }));
    await act(async () => { fireEvent.click(list().getByRole('button', { name: 'Подписать по снимку' })); });
    expect(toastText()).toContain('Подписей внутри комнат не нашлось');
    expect(names()).toEqual(['Помещение 1', 'Помещение 2']);
  });

  it('сообщает о сбое', async () => {
    start(level({ rooms: two() }));
    io.read.mockRejectedValue(new Error('x'));
    await act(async () => { fireEvent.click(list().getByRole('button', { name: 'Подписать по снимку' })); });
    expect(toastText()).toContain('Подписи не прочитались');
    expect(list().getByRole('button', { name: 'Подписать по снимку' })).toBeEnabled();
  });

  it('во время чтения занята и не запускается второй раз', async () => {
    start(level({ rooms: [two()[0]] }));
    const done = later();
    await act(async () => { fireEvent.click(list().getByRole('button', { name: 'Подписать по снимку' })); });
    expect(list().queryByRole('button', { name: 'Подписать по снимку' })).toBeNull();
    expect(list().getByText('Читаем подписи на снимке…')).toBeInTheDocument();
    await done(['Кухня']);
    expect(names()).toEqual(['Кухня']);
  });
});
