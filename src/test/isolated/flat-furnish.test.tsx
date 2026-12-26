import { useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { PlanItem, PlanLevel } from '../../core/planpoints';
import { PLAN_ITEMS } from '../../core/planpoints';
import type { Line } from '../../core/types';
import type { Cam } from '../../core/flatcam';
import { project as toScreen } from '../../core/flatcam';
import { flatFor } from '../../core/flat3d';
import { blankLevel } from '../../core/floorplan';
import { rectAt } from '../../core/roomplan';
import { FlatView } from '../../ui/flat3d/FlatView';

const gl = vi.hoisted(() => ({ make: vi.fn(), load: vi.fn(), dress: vi.fn(), hold: vi.fn(), place: vi.fn(), ease: vi.fn(), draw: vi.fn(), free: vi.fn() }));
vi.mock('../../ui/flat3d/painter', () => ({ colorsOf: () => ({}), makePainter: gl.make }));
vi.mock('../../ui/media', async load => ({ ...await load<object>(), mediaMatches: () => true }));

const W = 800;
const H = 600;
let frames: FrameRequestCallback[] = [];
let clock = 0;

const tick = (n = 1, ms = 20) => act(() => {
  for (let i = 0; i < n; i++) {
    clock += ms;
    const now = frames;
    frames = [];
    now.forEach(f => f(clock));
  }
});

beforeEach(() => {
  frames = [];
  clock = 1000;
  for (const f of Object.values(gl)) f.mockReset();
  gl.make.mockReturnValue({ load: gl.load, dress: gl.dress, hold: gl.hold, place: gl.place, ease: gl.ease, draw: gl.draw, free: gl.free });
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => { frames = []; });
  vi.stubGlobal('ResizeObserver', undefined);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(W);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(H);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const level = (items?: PlanItem[]): PlanLevel => ({
  ...blankLevel('lv', 'Квартира', 10, 10),
  rooms: [{ id: 'l', name: 'Гостиная', at: rectAt([100, 100, 560, 480]) }, { id: 'b', name: 'Спальня', at: rectAt([572, 100, 900, 480]) }],
  gaps: [{ id: 'd', k: 'door', x: 566, y: 400, w: 80, v: true, o: 1 }],
  ...(items ? { items } : {})
});

const NO_LINES: Line[] = [];
let now: PlanLevel;
function Host({ first }: { first: PlanLevel }) {
  const [lv, setLv] = useState(first);
  useEffect(() => { now = lv; }, [lv]);
  return <FlatView plan={{ levels: [lv] }} i={0} lines={NO_LINES} groups={new Map()} sel="" onSel={() => undefined} onLevel={v => setLv(was => ({ ...was, ...v }))} />;
}
const settled = async () => {
  await act(async () => { await vi.dynamicImportSettled(); await new Promise(done => setTimeout(done, 5)); });
  tick();
};
const open = async (items?: PlanItem[]) => {
  render(<Host first={level(items)} />);
  await settled();
  fireEvent.click(screen.getByRole('button', { name: 'Мебель' }));
  return within(screen.getByRole('complementary', { name: 'Мебель и отделка' }));
};
const press = (kit: ReturnType<typeof within>, name: string | RegExp) => fireEvent.click(kit.getByRole('button', { name, hidden: true }));
const goods = () => now.items ?? [];
const said = (kit: ReturnType<typeof within>) => kit.getByRole('status').textContent;
const stage = () => screen.getByRole('group', { name: /^(План сверху|Макет квартиры|Вы внутри)/ });
const cv = () => stage().querySelector('canvas') as HTMLCanvasElement;
const at = (x: number, y: number, z: number): [number, number] => {
  const [px, py] = toScreen((gl.draw.mock.lastCall as [Cam])[0], W / H, [x, y, z]);
  return [((px + 1) / 2) * W, ((1 - py) / 2) * H];
};
const ptr = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', [x, y]: [number, number]) => fireEvent[type](cv(), { pointerId: 1, clientX: x, clientY: y, button: 0 });

describe('мебель и отделка в 3D', () => {
  it('расставляет, отменяет, возвращает и убирает мебель', async () => {
    const kit = await open();
    expect((kit.getByRole('button', { name: 'Отменить' }) as HTMLButtonElement).disabled).toBe(true);
    press(kit, 'Обставить комнату');
    const one = goods().length;
    expect(one).toBeGreaterThan(2);
    expect(said(kit)).toBe('Поставлено предметов: ' + one);
    press(kit, 'Обставить всё');
    const all = goods().length;
    expect(all).toBeGreaterThan(one);
    press(kit, 'Отменить');
    expect(goods()).toHaveLength(one);
    expect(said(kit)).toBe('Действие отменено');
    press(kit, 'Вернуть');
    expect(goods()).toHaveLength(all);
    press(kit, 'Убрать всю мебель');
    expect(goods()).toHaveLength(0);
    fireEvent.keyDown(stage(), { code: 'KeyZ', ctrlKey: true });
    expect(goods()).toHaveLength(all);
    fireEvent.keyDown(stage(), { code: 'KeyZ', ctrlKey: true, shiftKey: true });
    expect(goods()).toHaveLength(0);
  });

  it('пол и стены меняются у выбранной комнаты', async () => {
    const kit = await open();
    fireEvent.change(kit.getByRole('combobox', { name: 'Комната' }), { target: { value: '1' } });
    fireEvent.click(kit.getByRole('radio', { name: 'Орех' }));
    const walls = within(kit.getByRole('group', { name: /^Стены/ })).getAllByRole('radio') as HTMLInputElement[];
    fireEvent.click(walls.find(r => !r.checked)!);
    const f = flatFor({ levels: [now] }, 0, NO_LINES)!;
    expect(f.rooms[1].floor).toBe('walnut');
    expect(f.rooms[0].floor).not.toBe('walnut');
    expect(f.rooms[1].paint).not.toBe(f.rooms[0].paint);
  });

  it('предмет можно добавить, изменить, сдвинуть, повернуть и убрать', async () => {
    const kit = await open();
    press(kit, 'Поставить: Стул');
    expect(goods()).toHaveLength(1);
    const own = within(kit.getByRole('region', { name: 'Выбранный предмет' }));
    const wide = own.getByLabelText('Ширина, м');
    fireEvent.change(wide, { target: { value: '0,6' } });
    fireEvent.blur(wide);
    expect(flatFor({ levels: [now] }, 0, NO_LINES)!.items[0].w).toBeCloseTo(0.6);
    const was = goods()[0];
    press(kit, 'Сдвинуть вправо на 5 см');
    expect(goods()[0]).not.toEqual(was);
    const turned = goods()[0];
    press(kit, 'Повернуть');
    expect(goods()[0].a ?? 0).not.toBe(turned.a ?? 0);
    fireEvent.keyDown(stage(), { key: 'Delete', code: 'Delete' });
    expect(goods()).toHaveLength(0);
    expect(said(kit)).toBe('Предмет убран');
    press(kit, 'Закрыть мебель и отделку');
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('предмет переносится пальцем, а сквозь стену не ставится', async () => {
    const kit = await open();
    press(kit, 'Поставить: Стул');
    tick();
    const body = () => flatFor({ levels: [now] }, 0, NO_LINES)!.items[0];
    const from = body();
    const grip = at(from.at[0], from.h * 0.4, from.at[1]);
    ptr('pointerDown', grip);
    ptr('pointerMove', [grip[0] + 30, grip[1] + 12]);
    ptr('pointerMove', [grip[0] + 45, grip[1] + 18]);
    tick();
    expect(gl.hold).toHaveBeenCalled();
    expect(gl.place).toHaveBeenCalled();
    ptr('pointerUp', [grip[0] + 45, grip[1] + 18]);
    tick();
    const moved = body();
    expect(Math.hypot(moved.at[0] - from.at[0], moved.at[1] - from.at[1])).toBeGreaterThan(0.05);
    const next = at(moved.at[0], moved.h * 0.4, moved.at[1]);
    ptr('pointerDown', next);
    ptr('pointerMove', [next[0] + 60, next[1]]);
    ptr('pointerMove', [W * 3, next[1]]);
    ptr('pointerUp', [W * 3, next[1]]);
    expect(body().at).toEqual(moved.at);
    expect(said(kit)).not.toBe('');
  });

  it('больше предела мебель не ставится', async () => {
    const many = Array.from({ length: PLAN_ITEMS }, (_x, i): PlanItem => ({ id: 'i' + i, k: 'rug', x: 300, y: 300, w: 2000, d: 1400, h: 12 }));
    const kit = await open(many);
    press(kit, 'Поставить: Стул');
    expect(goods()).toHaveLength(PLAN_ITEMS);
    expect(said(kit)).toContain('это предел');
  });

  it('линейка показывает расстояние между двумя точками на полу', async () => {
    render(<Host first={level()} />);
    await settled();
    fireEvent.click(screen.getByRole('radio', { name: 'Сверху' }));
    tick();
    fireEvent.click(screen.getByRole('button', { name: 'Линейка' }));
    expect(screen.getByText('Нажмите на две точки, чтобы измерить расстояние')).toBeTruthy();
    const mid = flatFor({ levels: [now] }, 0, NO_LINES)!.rooms[0].mid;
    for (const x of [mid[0] - 1, mid[0] + 1]) {
      const p = at(x, 0, mid[1]);
      ptr('pointerDown', p);
      ptr('pointerUp', p);
      tick();
    }
    const got = Number(screen.getByText(/^Расстояние/).textContent!.replace(/[^\d,]/g, '').replace(',', '.'));
    expect(Math.abs(got - 2)).toBeLessThanOrEqual(0.02);
  });
});
