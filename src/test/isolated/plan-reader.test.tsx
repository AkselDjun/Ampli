import { useReducer } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FloorPlan } from '../../ui/floorplan/FloorPlan';
import type { ReadFloor, ReadStep } from '../../ui/floorplan/planReader';
import { keepFresh } from '../../ui/floorplan/freshPlans';
import { calcAll } from '../../core/calc';
import { blankLevel } from '../../core/floorplan';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import type { Project } from '../../core/types';
import type { State } from '../../store/reducer';
import { reducer } from '../../store/reducer';
import { toastText } from '../ui/util';

const io = vi.hoisted(() => ({ read: vi.fn(), photo: vi.fn(), put: vi.fn() }));
vi.mock('../../ui/floorplan/planReader', () => ({ readFloor: io.read }));
vi.mock('../../store/photos', async orig => ({ ...(await orig<typeof import('../../store/photos')>()), getPhoto: io.photo, putPhoto: io.put }));
vi.mock('../../ui/floorplan/usePlanImage', () => ({ usePlanImage: () => ({ url: 'blob:plan', lost: false }) }));

const rect = (l: number, t: number, r: number, b: number): number[] => [l, t, r, t, r, b, l, b];
const GOT: ReadFloor = {
  rooms: [{ id: 'r1', name: 'Кухня', at: rect(100, 100, 400, 400), area: 12 }, { id: 'r2', name: 'Помещение 2', at: rect(420, 100, 800, 400) }],
  gaps: [{ id: 'g1', k: 'door', x: 400, y: 200, w: 80, v: 1 } as unknown as ReadFloor['gaps'][number]],
  cal: [20, 900, 980, 900, 9600],
  doubts: { r1: 'area', g1: 'gap' },
  image: null,
  turned: false,
  warp: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  from: [1000, 1000],
  size: [1000, 1000]
};
const nop = () => undefined;
let last: Project;

function Host({ p }: { p: Project }) {
  const [s, dispatch] = useReducer(reducer, { list: [p], cur: p.id, sel: p.lines[0]?.id ?? null } as unknown as State);
  const now = s.list.find(x => x.id === s.cur) as Project;
  Object.assign(seen, { now });
  return <FloorPlan open onClose={nop} p={now} a={calcAll(now.lines, now.cfg)} sel={s.sel} dispatch={dispatch} onPrint={nop} />;
}
const seen: { now?: Project } = {};
const level = () => { last = seen.now as Project; return last.plan?.levels[0]; };
const show = (img = 'shot') => render(<Host p={{ ...newProject(sample(), 'Кирова 5'), plan: { levels: [{ ...blankLevel('lv', 'Квартира', 10, 10), cal: undefined, img }] } }} />);
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const start = async () => {
  fireEvent.click(screen.getByRole('radio', { name: 'Стены' }));
  await act(async () => { press('Найти все стены'); });
};

beforeAll(() => {
  vi.stubGlobal('Worker', class {});
  vi.stubGlobal('OffscreenCanvas', class {});
  vi.stubGlobal('createImageBitmap', nop);
  vi.stubGlobal('DecompressionStream', class {});
});
beforeEach(() => {
  for (const f of Object.values(io)) f.mockReset();
  io.photo.mockResolvedValue(new Blob(['x'], { type: 'image/jpeg' }));
  io.read.mockResolvedValue(GOT);
});

describe('поиск стен по снимку', () => {
  it('показывает шаг, затем ставит комнаты, двери и масштаб, «Вернуть» убирает найденное', async () => {
    let done: (x: ReadFloor) => void = nop;
    let say: (s: ReadStep) => void = nop;
    io.read.mockImplementation((_f: Blob, on: (s: ReadStep) => void) => { say = on; return new Promise<ReadFloor>(ok => { done = ok; }); });
    show();
    await start();
    act(() => say('walls'));
    expect(screen.getByText('Шаг 4 из 5. Ищем стены, двери и окна…')).toBeTruthy();
    await act(async () => { done(GOT); });
    expect(level()).toMatchObject({ rooms: [{ name: 'Кухня' }, { name: 'Помещение 2' }], gaps: [{ k: 'door' }], cal: GOT.cal });
    expect(toastText()).toContain('Найдено: 2 помещения, 1 дверь, 0 окон');
    expect(screen.getByText(/2 места на плане стоит проверить/)).toBeTruthy();
  });

  it('ведёт по сомнительным местам и снимает отметку', async () => {
    show();
    await start();
    press('Проверить');
    expect(screen.getByText(/Площадь не сходится с подписью/)).toBeTruthy();
    expect(document.querySelectorAll('.pl-room.doubt')).toHaveLength(1);
    press('Здесь верно');
    expect(document.querySelectorAll('.pl-room.doubt')).toHaveLength(0);
    expect(screen.getByText(/Проверьте, дверь ли это, и ширину/)).toBeTruthy();
    press('Здесь верно');
    expect(document.querySelector('.fp-lost')).toBeNull();
  });

  it('без размеров на плане просит длину одной стены', async () => {
    io.read.mockResolvedValue({ ...GOT, cal: undefined, doubts: {} });
    show();
    await start();
    fireEvent.change(screen.getByLabelText('Длина отмеченной стены, м'), { target: { value: '3,8' } });
    press('Сохранить масштаб');
    expect(level()?.cal).toEqual([420, 100, 800, 100, 3800]);
  });

  it('объясняет, что не так со снимком, и план не трогает', async () => {
    io.read.mockResolvedValue({ ...GOT, rooms: [], gaps: [], bad: 'blur' });
    show();
    await start();
    expect(screen.getByText(/Снимок размытый/)).toBeTruthy();
    expect(level()?.rooms).toBeUndefined();
    press('Обвести вручную');
    expect(screen.queryByText(/Снимок размытый/)).toBeNull();
  });

  it('остановка ничего не ставит, даже если поиск успел закончить', async () => {
    let done: (x: ReadFloor) => void = nop;
    io.read.mockImplementation(() => new Promise<ReadFloor>(ok => { done = ok; }));
    show();
    await start();
    press('Остановить');
    await act(async () => { done(GOT); });
    expect(level()?.rooms).toBeUndefined();
  });

  it('сбой предлагает повторить', async () => {
    io.read.mockRejectedValueOnce(new Error('x'));
    show();
    await start();
    await act(async () => { press('Найти ещё раз'); });
    expect(level()?.rooms).toHaveLength(2);
  });

  it('снимок из нового проекта читается сразу, один раз', async () => {
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    keepFresh('new', file);
    show('new');
    await waitFor(() => expect(level()?.rooms).toHaveLength(2));
    expect(io.read).toHaveBeenCalledTimes(1);
    expect(io.read.mock.calls[0][0]).toBe(file);
  });
});
