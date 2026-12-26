import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { PlanLevel, SitePlan } from '../../core/planpoints';
import type { Target } from '../../core/planedit';
import type { Rect } from '../../core/roomplan';
import { blankLevel } from '../../core/floorplan';
import { rectAt, roomArea, setGap, setRoom } from '../../core/roomplan';
import { GapBox, RoomBox, RoomList } from '../../ui/floorplan/WallSide';
import type { Walls } from '../../ui/floorplan/useWalls';
import { useWalls } from '../../ui/floorplan/useWalls';
import { wallHint, wallPlace } from '../../ui/floorplan/planText';

const found = vi.hoisted(() => ({ room: vi.fn(), gap: vi.fn(), skew: vi.fn(), tilt: vi.fn(), bad: vi.fn(), ok: vi.fn(), scale: vi.fn(), read: vi.fn() }));
vi.mock('../../ui/floorplan/wallSearch', () => ({ searchRoom: found.room, searchGap: found.gap, searchSkew: found.skew }));
vi.mock('../../ui/floorplan/planImage', () => ({ tiltPlanImage: found.tilt, imageFail: () => 'Снимок не открылся' }));
vi.mock('../../ui/toast', () => ({ toastBad: found.bad }));

const LIVING: Rect = [100, 100, 500, 500];
const live: { w: Walls; plan: SitePlan; sel: Target | null } = { w: null as never, plan: { levels: [] }, sel: null };

function Host({ start, image }: { start: PlanLevel; image: boolean }) {
  const [plan, setPlan] = useState<SitePlan>({ levels: [start] });
  const [sel, setSel] = useState<Target | null>(null);
  const w = useWalls({ on: true, plan, i: 0, image, room: sel?.k === 'room' ? sel.id : '', commit: setPlan, tell: text => found.ok(text, { run: () => setPlan(plan) }), onSel: setSel, onScale: found.scale, onRead: found.read });
  Object.assign(live, { w, plan, sel });
  return null;
}

const open = (more: Partial<PlanLevel> = {}, image = true) => render(<Host start={{ ...blankLevel('a', 'Квартира', 10, 10), ...(image ? { img: 'shot' } : {}), ...more }} image={image} />);
const lv = () => live.plan.levels[0];
const tap = (x: number, y: number) => act(async () => { live.w.onRoom(x, y); });
const drag = (r: Rect) => act(async () => { live.w.onRect(r); });

beforeEach(() => {
  for (const f of Object.values(found)) f.mockReset();
  found.skew.mockResolvedValue(0);
  found.gap.mockResolvedValue(null);
});

describe('обводка комнат', () => {
  it('ставит найденную комнату и выбирает её, повторное нажатие внутрь новую не ищет', async () => {
    found.room.mockResolvedValue(rectAt(LIVING));
    open();
    await tap(300, 300);
    expect(lv().rooms).toHaveLength(1);
    expect(roomArea(lv().rooms![0].at, 10)).toBeCloseTo(16);
    expect(live.sel).toEqual({ k: 'room', id: lv().rooms![0].id });
    await tap(200, 200);
    expect(found.room).toHaveBeenCalledTimes(1);
    expect(lv().rooms).toHaveLength(1);
  });

  it('говорит, что делать, если стен нет, поиск сорвался или найденное накрывает готовую комнату', async () => {
    open({ rooms: [{ id: 'r', name: 'Кухня', at: rectAt(LIVING) }] });
    found.room.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce(rectAt([50, 50, 900, 900]));
    for (let i = 1; i <= 3; i++) {
      await tap(700, 700);
      expect(found.bad).toHaveBeenCalledTimes(i);
      expect(found.bad).toHaveBeenLastCalledWith(expect.stringContaining('Протяните прямоугольник'));
    }
    expect(lv().rooms).toHaveLength(1);
    expect(live.w.busy).toBe(false);
  });

  it('на чистом листе ставит комнату 3 × 3 м, а мелкий прямоугольник не берёт', async () => {
    open({}, false);
    await tap(500, 500);
    expect(roomArea(lv().rooms![0].at, 10)).toBeCloseTo(9);
    await drag([10, 10, 30, 30]);
    expect(found.bad).toHaveBeenCalledWith(expect.stringContaining('слишком мал'));
    expect(lv().rooms).toHaveLength(1);
  });

  it('присоединяет вторую часть и отказывает, если она стоит отдельно', async () => {
    open();
    await drag(LIVING);
    act(() => live.w.setJoining(true));
    await tap(300, 300);
    expect(found.bad).toHaveBeenLastCalledWith(expect.stringContaining('рядом с помещением'));
    await drag([800, 800, 950, 950]);
    expect(found.bad).toHaveBeenLastCalledWith(expect.stringContaining('не касается'));
    await drag([500, 100, 800, 250]);
    expect(lv().rooms).toHaveLength(1);
    expect(lv().rooms![0].at).toHaveLength(12);
    expect(live.w.joining).toBe(false);
  });

  it('без масштаба не ищет стены и не ругает размер, а просит масштаб', async () => {
    open({ cal: undefined });
    await tap(300, 300);
    await drag(LIVING);
    await act(async () => { live.w.onGap('door', 300, 300); });
    expect(found.bad.mock.calls.map(c => String(c[0]).slice(0, 23))).toEqual(Array(3).fill('Сначала задайте масштаб'));
    expect(found.scale).toHaveBeenCalledTimes(3);
    expect(found.room).not.toHaveBeenCalled();
    expect(lv().rooms).toBeUndefined();
  });

  it('добавленная часть уносит только свою стену, дверь на прежней стене остаётся', async () => {
    open({ rooms: [{ id: 'r', name: 'Кухня', at: rectAt(LIVING) }], gaps: [{ id: 'g', k: 'door', x: 150, y: 500, w: 80 }] });
    act(() => live.w.onRoom(300, 300));
    act(() => live.w.setJoining(true));
    await drag([300, 500, 500, 700]);
    expect(lv().rooms![0].at).toHaveLength(12);
    expect(lv().gaps).toEqual([{ id: 'g', k: 'door', x: 150, y: 500, w: 80 }]);
  });
});

describe('комната с косыми стенами', () => {
  const SLANT = [100, 100, 400, 100, 600, 300, 600, 500, 100, 500];

  it('ставит найденный контур как есть, а соседнюю комнату рядом с косой стеной не считает занятой', async () => {
    open({ rooms: [{ id: 'r', name: 'Кухня', at: rectAt([610, 100, 800, 500]) }] });
    found.room.mockResolvedValue(SLANT);
    await tap(200, 200);
    expect(lv().rooms).toHaveLength(2);
    expect(lv().rooms![1].at).toEqual(SLANT);
    expect(found.room).toHaveBeenLastCalledWith('shot', 200, 200, 10, false);
  });

  it('контур по углам становится помещением, пересечение и мелочь не берёт', async () => {
    open();
    let done = true;
    act(() => { done = live.w.onPath([100, 100, 500, 500, 500, 100, 100, 500]); });
    expect(done).toBe(false);
    expect(found.bad).toHaveBeenLastCalledWith(expect.stringContaining('пересекаются'));
    act(() => { done = live.w.onPath([100, 100, 130, 100, 100, 130]); });
    expect(done).toBe(false);
    expect(found.bad).toHaveBeenLastCalledWith(expect.stringContaining('слишком мал'));
    act(() => { done = live.w.onPath(SLANT); });
    expect(done).toBe(true);
    expect(lv().rooms![0].at).toEqual(SLANT);
    expect(live.sel).toEqual({ k: 'room', id: lv().rooms![0].id });
  });
});

describe('двери и окна', () => {
  const kitchen = { rooms: [{ id: 'r', name: 'Кухня', at: rectAt(LIVING) }] };
  const put = (k: 'door' | 'win', x: number, y: number) => act(async () => { live.w.onGap(k, x, y); });

  it('берёт ширину проёма со снимка, а без него обычную', async () => {
    open(kitchen);
    found.gap.mockResolvedValueOnce([160, 250]);
    await put('door', 300, 502);
    expect(lv().gaps![0]).toMatchObject({ k: 'door', x: 305, y: 500, w: 90 });
    await put('win', 101, 300);
    expect(lv().gaps![1]).toMatchObject({ k: 'win', x: 100, w: 140, v: true });
    found.gap.mockRejectedValueOnce(new Error('x'));
    await put('door', 499, 300);
    expect(lv().gaps![2].w).toBe(80);
  });

  it('просит нажать на стену или сначала обвести комнату', async () => {
    const { unmount } = open(kitchen);
    await put('door', 300, 300);
    expect(found.bad).toHaveBeenLastCalledWith(expect.stringContaining('ближе к стене'));
    unmount();
    open();
    await put('win', 300, 300);
    expect(found.bad).toHaveBeenLastCalledWith(expect.stringContaining('Сначала обведите'));
  });
});

describe('наклон снимка', () => {
  it('предлагает выровнять, пока комнат нет, и возвращает прежний снимок', async () => {
    found.skew.mockResolvedValue(2);
    found.tilt.mockResolvedValue({ img: 'flat', ratio: 1.05, scale: 0.97 });
    open();
    await waitFor(() => expect(live.w.tilt).toBe(2));
    await act(async () => live.w.straighten());
    expect(found.tilt).toHaveBeenCalledWith('shot', -2);
    expect(lv()).toMatchObject({ img: 'flat', ratio: 1.05 });
    act(() => found.ok.mock.calls[0][1].run());
    expect(lv().img).toBe('shot');
  });

  it('не выравнивает снимок под комнатой, обведённой, пока он выравнивался', async () => {
    found.skew.mockResolvedValue(2);
    let done: (x: unknown) => void = () => undefined;
    found.tilt.mockReturnValue(new Promise(ok => { done = ok; }));
    open();
    await waitFor(() => expect(live.w.tilt).toBe(2));
    act(() => live.w.straighten());
    await drag(LIVING);
    await act(async () => done({ img: 'flat', ratio: 1.05, scale: 0.97 }));
    expect(lv()).toMatchObject({ img: 'shot', ratio: 1 });
    expect(lv().rooms).toHaveLength(1);
    expect(found.bad).toHaveBeenLastCalledWith(expect.stringContaining('уже есть помещения'));
  });

  it('не предлагает на ровном снимке и сообщает о сбое', async () => {
    found.skew.mockResolvedValue(3);
    found.tilt.mockRejectedValue(new Error('x'));
    const { unmount } = open();
    await waitFor(() => expect(live.w.tilt).toBe(3));
    await act(async () => live.w.straighten());
    expect(found.bad).toHaveBeenCalledWith('Снимок не открылся');
    unmount();
    found.skew.mockResolvedValue(0.25);
    open();
    await act(async () => undefined);
    expect(live.w.tilt).toBe(0);
  });
});

describe('карточки режима «Стены»', () => {
  const base: PlanLevel = { ...blankLevel('a', 'Квартира', 10, 10), rooms: [{ id: 'r', name: 'Кухня', at: rectAt(LIVING) }], gaps: [{ id: 'g', k: 'door', x: 300, y: 500, w: 80 }] };

  it('размер в метрах меняет комнату, список показывает сумму площадей', () => {
    const size = vi.fn();
    render(<><RoomBox r={base.rooms![0]} lv={base} zones={['Кухня']} joining={false} bent={false} corner={false} onBent={vi.fn()} onCorner={vi.fn()} onName={vi.fn()} onTake={vi.fn()} onSize={size} onLevel={vi.fn()} onJoin={vi.fn()} onDrop={vi.fn()} onDone={vi.fn()} /><RoomList lv={base} on="r" onPick={vi.fn()} /></>);
    fireEvent.change(screen.getByLabelText('Ширина, м'), { target: { value: '3,5' } });
    expect(size).toHaveBeenLastCalledWith(350, null, base);
    fireEvent.change(screen.getByLabelText('Длина, м'), { target: { value: '5' } });
    expect(size).toHaveBeenLastCalledWith(null, 500, base);
    expect(screen.getByText(/Проёмы: дверь 0,8/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Кухня/ })).toHaveAttribute('aria-current', 'true');
  });

  it('у косой комнаты видны длины стен, угол удаляется, а прямоугольник не добавляется', () => {
    const [bent, corner, sized] = [vi.fn(), vi.fn(), vi.fn()];
    const at = [100, 100, 400, 100, 600, 300, 600, 500, 100, 500];
    const box = (shape: number[], on = false) => <RoomBox r={{ id: 'r', name: 'Кухня', at: shape }} lv={{ ...base, rooms: [{ id: 'r', name: 'Кухня', at: shape }] }} zones={[]} joining={false} bent={on} corner={on} onBent={bent} onCorner={corner} onName={vi.fn()} onTake={vi.fn()} onSize={vi.fn()} onLevel={sized} onJoin={vi.fn()} onDrop={vi.fn()} onDone={vi.fn()} />;
    const { rerender } = render(box(rectAt(LIVING)));
    fireEvent.click(screen.getByRole('button', { name: 'Косые стены' }));
    expect(bent).toHaveBeenCalled();
    rerender(box(at, true));
    const sides = [1, 2, 3, 4, 5].map(n => screen.getByLabelText('Стена ' + n + ', м'));
    expect(sides.map(q => q.getAttribute('placeholder'))).toEqual(['3,00', '2,83', '2,00', '5,00', '4,00']);
    fireEvent.change(sides[2], { target: { value: '2,2' } });
    expect((sized.mock.lastCall![0] as PlanLevel).rooms![0].sz![2]).toBe(2200);
    fireEvent.click(screen.getByRole('button', { name: 'Удалить угол' }));
    expect(corner).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Добавить часть' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Косые стены' })).toBeNull();
  });

  it('проём меняет вид и ширину', () => {
    const set = vi.fn();
    render(<GapBox g={base.gaps![0]} lv={base} onSet={set} onDrop={vi.fn()} onDone={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Куда открывается'), { target: { value: 'none' } });
    expect(set).toHaveBeenLastCalledWith({ o: 0 });
    fireEvent.change(screen.getByLabelText('Куда открывается'), { target: { value: 'b' } });
    expect((set.mock.lastCall![0] as { o: number }).o).toBeGreaterThan(2);
    fireEvent.click(screen.getByRole('radio', { name: 'Окно' }));
    expect(set).toHaveBeenLastCalledWith({ k: 'win' });
    fireEvent.change(screen.getByLabelText('Ширина, м'), { target: { value: '0,9' } });
    expect(set).toHaveBeenLastCalledWith({ w: 90 });
    expect(setGap(base, 'g', { w: 90 }).gaps![0].w).toBe(90);
    expect(setRoom(base, 'r', { name: 'Зал' }).rooms![0].name).toBe('Зал');
  });

  it('подсказки зависят от снимка и того, что уже обведено', () => {
    expect(wallHint('room', true, false, '')).toContain('Нажмите внутрь');
    expect(wallHint('room', false, false, '')).toContain('Протяните');
    expect(wallHint('room', true, true, 'Коридор')).toContain('«Коридор»');
    expect(wallHint('room', false, true, 'Коридор')).toContain('«Коридор»');
    expect(wallHint('door', true, false, '')).toContain('Сначала обведите');
    expect(wallHint('win', true, true, '')).toContain('где окно');
    expect(wallHint('sel', true, true, '')).toContain('Нажмите на помещение');
    expect(new Set([wallPlace('room', true), wallPlace('room', false), wallPlace('door', true), wallPlace('win', true), wallPlace('path', true)]).size).toBe(5);
    expect([0, 1, 3].map(n => wallHint('path', true, true, '', n)).map(s => s.slice(0, 17))).toEqual(['Нажмите на первый', 'Нажмите на следую', 'Нажмите на следую']);
    expect(wallHint('path', true, true, '', 3)).toContain('нажмите на первый');
  });
});
