import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { Project } from '../../core/types';
import type { PlanLevel } from '../../core/planpoints';
import type { Cam } from '../../core/flatcam';
import { project as toScreen } from '../../core/flatcam';
import { flatOf } from '../../core/flat3d';
import { calcAll } from '../../core/calc';
import { blankLevel } from '../../core/floorplan';
import { newProject } from '../../core/project';
import { rectAt } from '../../core/roomplan';
import { roomLine, sample } from '../../core/templates';
import { CabFlat } from '../../ui/flat3d/CabFlat';
import { FlatList, FlatView } from '../../ui/flat3d/FlatView';
import { Show3d } from '../../ui/flat3d/Show3d';
import { groupTags } from '../../ui/flat3d/groups';
import type { Look } from '../../ui/flat3d/painter';

const gl = vi.hoisted(() => ({ make: vi.fn(), load: vi.fn(), draw: vi.fn(), free: vi.fn(), calm: { on: true } }));
vi.mock('../../ui/flat3d/painter', () => ({ colorsOf: () => ({}), makePainter: gl.make }));
vi.mock('../../ui/media', async load => ({ ...await load<object>(), mediaMatches: () => gl.calm.on }));

const W = 800;
const H = 600;
let frames: FrameRequestCallback[] = [];
let clock = 0;

const tick = (ms = 20, n = 1) => act(() => {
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
  gl.calm.on = true;
  for (const f of [gl.make, gl.load, gl.draw, gl.free]) f.mockReset();
  gl.make.mockReturnValue({ load: gl.load, draw: gl.draw, free: gl.free });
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

const level = (more: Partial<PlanLevel> = {}): PlanLevel => ({
  ...blankLevel('lv', 'Первый этаж', 10, 10),
  rooms: [{ id: 'k', name: 'Кухня', at: rectAt([100, 100, 500, 400]) }, { id: 'b', name: 'Спальня', at: rectAt([515, 100, 900, 400]) }],
  gaps: [{ id: 'd', k: 'door', x: 507, y: 250, w: 80, v: true }],
  panels: [{ board: '', x: 100, y: 250 }],
  pts: [{ id: 'p1', k: 's', line: 'a', x: 300, y: 100, n: 2 }, { id: 'p2', k: 'w', line: 'b', x: 700, y: 400 }],
  ...more
});
const project = (levels: PlanLevel[] = [level()]): Project => {
  const lines = [{ ...roomLine('Розетки: кухня', 'socket', 8, 'Кухня', [['Чайник', 2200, 1]]), id: 'a' }, { ...roomLine('Свет', 'light', 8, 'Спальня', [['Светильник', 60, 1]]), id: 'b' }];
  const p = newProject({ ...sample(), lines }, 'Кирова 5');
  return { ...p, lines, plan: { levels } };
};

const picked = vi.fn();
function Host({ p, act: run }: { p: Project; act?: (id: string) => void }) {
  const [sel, setSel] = useState('');
  const groups = groupTags(calcAll(p.lines, p.cfg));
  const on = (id: string) => { picked(id); setSel(id); };
  const same = { plan: p.plan!, i: 0, lines: p.lines, groups, sel, onSel: on };
  return <><FlatView {...same} act={run && { label: 'Изменить', run }} spare={<button type="button">Чертежи</button>} /><FlatList {...same} /></>;
}
const show = (p = project(), run?: (id: string) => void) => {
  const r = render(<Host p={p} act={run} />);
  tick();
  return r;
};
const last = (): { cam: Cam; look: Look } => {
  const [cam, , , look] = gl.draw.mock.lastCall as [Cam, number, number, Look];
  return { cam, look };
};
const stage = () => screen.getByRole('group', { name: /^(Квартира сверху|Вы внутри)/ });
const cv = () => stage().querySelector('canvas') as HTMLCanvasElement;
const ptr = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', x: number, y: number, id = 1, more = {}) => fireEvent[type](cv(), { pointerId: id, clientX: x, clientY: y, button: 0, ...more });
const tapAt = (x: number, y: number) => { ptr('pointerDown', x, y); ptr('pointerUp', x, y); tick(); };
const spot = (at: [number, number, number]): [number, number] => {
  const [x, y] = toScreen(last().cam, W / H, at);
  return [((x + 1) / 2) * W, ((1 - y) / 2) * H];
};

describe('квартира в 3D', () => {
  it('открывается сверху, вход в комнату кнопкой с названием, «Сверху» возвращает обратно', () => {
    show();
    expect(gl.load).toHaveBeenCalledTimes(1);
    expect(last().look.inside).toBe(false);
    expect(last().cam.eye[1]).toBeGreaterThan(4);
    fireEvent.click(screen.getByRole('button', { name: 'Войти: Спальня' }));
    tick();
    expect(last().look.inside).toBe(true);
    expect(last().cam.eye[1]).toBeCloseTo(1.6);
    expect(stage().getAttribute('aria-label')).toContain('Вы внутри: Спальня');
    expect((screen.getByLabelText('Помещение') as HTMLSelectElement).selectedOptions[0].text).toBe('Спальня');
    fireEvent.change(screen.getByLabelText('Помещение'), { target: { value: '0' } });
    tick();
    expect(stage().getAttribute('aria-label')).toContain('Кухня');
    fireEvent.click(screen.getByRole('radio', { name: 'Сверху' }));
    tick();
    expect(last().look.inside).toBe(false);
    fireEvent.click(screen.getByRole('radio', { name: 'Внутри' }));
    tick();
    expect(last().look.inside).toBe(true);
  });

  it('нажатие на пол комнаты сверху входит в неё, внутри нажатие на пол подводит ближе', () => {
    const p = project();
    show(p);
    const f = flatOf(p.plan!, 0, p.lines)!;
    tapAt(...spot([f.rooms[1].mid[0], 0, f.rooms[1].mid[1]]));
    expect(stage().getAttribute('aria-label')).toContain('Спальня');
    fireEvent.keyDown(stage(), { code: 'PageDown' });
    tick(20, 20);
    fireEvent.keyUp(stage(), { code: 'PageDown' });
    tick();
    const { cam } = last();
    const goal: [number, number, number] = [cam.eye[0] + Math.sin(cam.yaw) * 1.5, 0, cam.eye[2] - Math.cos(cam.yaw) * 1.5];
    const [x, y] = spot(goal);
    expect(y).toBeLessThan(H);
    tapAt(x, y);
    expect(Math.hypot(last().cam.eye[0] - goal[0], last().cam.eye[2] - goal[2])).toBeLessThan(0.05);
  });

  it('клавиши и кнопки двигают, пока их держат', () => {
    show();
    const yaw = last().cam.yaw;
    fireEvent.keyDown(stage(), { code: 'ArrowRight' });
    tick(20, 5);
    fireEvent.keyUp(stage(), { code: 'ArrowRight' });
    tick();
    const turned = last().cam.yaw;
    expect(turned).not.toBeCloseTo(yaw, 3);
    tick(20, 5);
    expect(last().cam.yaw).toBe(turned);
    const high = last().cam.eye[1];
    fireEvent.click(screen.getByRole('button', { name: 'Приблизить' }));
    tick();
    expect(last().cam.eye[1]).toBeLessThan(high);
    fireEvent.click(screen.getByRole('button', { name: 'Войти: Кухня' }));
    tick();
    const from = last().cam.eye;
    const go = screen.getByRole('button', { name: 'Шаг вправо' });
    fireEvent.pointerDown(go, { pointerId: 3, button: 0 });
    tick(20, 10);
    fireEvent.pointerUp(go, { pointerId: 3 });
    tick();
    expect(Math.hypot(last().cam.eye[0] - from[0], last().cam.eye[2] - from[2])).toBeGreaterThan(0.1);
    const { pitch } = last().cam;
    fireEvent.keyDown(stage(), { code: 'PageUp' });
    tick(20, 5);
    fireEvent.blur(stage());
    expect(last().cam.pitch).toBeGreaterThan(pitch);
    fireEvent.keyDown(stage(), { code: 'ArrowUp', ctrlKey: true });
    fireEvent.keyDown(stage(), { code: 'KeyQ' });
    const still = last().cam;
    tick(20, 3);
    expect(last().cam).toEqual(still);
  });

  it('палец поворачивает, два пальца приближают, колесо меняет масштаб', () => {
    show();
    const a = last().cam;
    ptr('pointerDown', 400, 300);
    ptr('pointerMove', 403, 300);
    ptr('pointerMove', 460, 340);
    tick();
    const b = last().cam;
    expect(b.yaw).toBeLessThan(a.yaw);
    ptr('pointerDown', 300, 300, 2);
    ptr('pointerMove', 200, 300, 2);
    tick();
    const c = last().cam;
    expect(c.eye[1]).toBeLessThan(b.eye[1]);
    ptr('pointerUp', 460, 340);
    ptr('pointerUp', 200, 300, 2);
    fireEvent.wheel(cv(), { deltaY: 100 });
    tick();
    expect(last().cam.eye[1]).toBeGreaterThan(c.eye[1]);
    expect(picked).not.toHaveBeenCalledWith('p1');
    fireEvent.click(screen.getByRole('button', { name: 'Войти: Кухня' }));
    tick();
    const d = last().cam;
    ptr('pointerDown', 400, 300);
    ptr('pointerMove', 300, 300);
    fireEvent.wheel(cv(), { deltaY: -100 });
    tick();
    expect(last().cam.yaw).toBeGreaterThan(d.yaw);
    expect(last().cam.eye).not.toEqual(d.eye);
  });

  it('точка из списка показывает помещение, высоту, группу и аппарат, к ней можно подойти и изменить', () => {
    const edit = vi.fn();
    show(project(), edit);
    const list = within(screen.getByRole('region', { name: 'Точки по комнатам' }));
    fireEvent.click(list.getByRole('button', { name: /Розетка ×2.*30.см от пола/, hidden: true }));
    tick();
    const card = within(screen.getByRole('region', { name: 'Выбранная точка' }));
    expect(card.getByText(/^Кухня, 30.см от пола$/)).toBeTruthy();
    expect(card.getByText(/^01 Розетки: кухня, (дифавтомат|автомат) /)).toBeTruthy();
    fireEvent.click(card.getByRole('button', { name: 'Подойти' }));
    tick();
    expect(stage().getAttribute('aria-label')).toContain('Кухня');
    const p = project();
    const m = flatOf(p.plan!, 0, p.lines)!.marks.find(x => x.id === 'p1')!;
    const [x] = spot(m.at);
    expect(x).toBeCloseTo(W / 2, 0);
    fireEvent.click(card.getByRole('button', { name: 'Изменить' }));
    expect(edit).toHaveBeenCalledWith('p1');
    fireEvent.click(card.getByRole('button', { name: 'Закрыть карточку точки' }));
    expect(screen.queryByRole('region', { name: 'Выбранная точка' })).toBeNull();
    tick();
    tapAt(...spot(m.at));
    expect(picked).toHaveBeenLastCalledWith('p1');
  });

  it('стены насквозь, скрытый кабель и одна группа меняют рисунок', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Сквозь стены' }));
    fireEvent.click(screen.getByRole('button', { name: 'Кабель и штробы' }));
    fireEvent.change(screen.getByLabelText('Какую группу выделить'), { target: { value: 'b' } });
    tick();
    expect(last().look).toMatchObject({ through: true, cable: false, active: 1 });
    fireEvent.change(screen.getByLabelText('Какую группу выделить'), { target: { value: '' } });
    tick();
    expect(last().look.active).toBe(-1);
  });

  it('с анимацией камера летит, а при уменьшении движения встаёт сразу', () => {
    gl.calm.on = false;
    show();
    const top = last().cam.eye[1];
    fireEvent.click(screen.getByRole('button', { name: 'Войти: Кухня' }));
    tick(200);
    expect(last().cam.eye[1]).toBeLessThan(top);
    expect(last().cam.eye[1]).toBeGreaterThan(1.7);
    tick(700);
    tick();
    expect(last().cam.eye[1]).toBeCloseTo(1.6);
    fireEvent.click(screen.getByRole('radio', { name: 'Сверху' }));
    tick(100);
    expect(last().cam.eye[1]).toBeLessThan(top);
    tick(700, 2);
    expect(last().cam.eye[1]).toBeCloseTo(top);
  });

  it('без движения кадры не рисуются, после закрытия память освобождается', () => {
    const { unmount } = show();
    tick(20, 3);
    const n = gl.draw.mock.calls.length;
    tick(20, 10);
    expect(gl.draw).toHaveBeenCalledTimes(n);
    unmount();
    expect(gl.free).toHaveBeenCalledTimes(1);
  });

  it('правка плана остаётся на экране, взгляд не сбрасывается', () => {
    const p = project();
    const { rerender } = show(p);
    fireEvent.click(screen.getByRole('button', { name: 'Войти: Спальня' }));
    tick();
    const { cam } = last();
    rerender(<Host p={{ ...p, plan: { levels: [level({ ceil: 3000 })] } }} />);
    tick();
    expect(gl.load).toHaveBeenCalledTimes(2);
    expect(last().cam.eye).toEqual(cam.eye);
  });

  it('если браузер не рисует 3D, вместо рисунка подсказка, а список точек работает', () => {
    gl.make.mockReturnValue(null);
    show();
    expect(screen.getByText(/Этот браузер не показывает 3D/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Чертежи' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Приблизить' })).toBeNull();
    const list = within(screen.getByRole('region', { name: 'Точки по комнатам' }));
    fireEvent.click(list.getByRole('button', { name: /Выключатель/, hidden: true }));
    expect(within(screen.getByRole('region', { name: 'Выбранная точка' })).queryByRole('button', { name: 'Подойти' })).toBeNull();
  });

  it('рисунок возвращается, если браузер забирал видеопамять', () => {
    show();
    fireEvent(cv(), new Event('webglcontextlost', { cancelable: true }));
    const n = gl.draw.mock.calls.length;
    tick(20, 2);
    expect(gl.draw).toHaveBeenCalledTimes(n);
    fireEvent(cv(), new Event('webglcontextrestored'));
    tick();
    expect(gl.make).toHaveBeenCalledTimes(2);
    expect(gl.draw.mock.calls.length).toBeGreaterThan(n);
  });
});

describe('3D у заказчика', () => {
  it('флажок виден, только когда на плане обведены комнаты', () => {
    const send = vi.fn();
    const { rerender } = render(<Show3d p={project([level({ rooms: undefined })])} dispatch={send} />);
    expect(screen.queryByRole('checkbox')).toBeNull();
    rerender(<Show3d p={project()} dispatch={send} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Показать заказчику квартиру в 3D' }));
    expect(send).toHaveBeenCalledWith({ t: 'show3d', on: true });
  });

  it('этажи переключаются, пустые этажи не показываются', () => {
    const p = project([level(), level({ id: 'no', name: 'Подвал', rooms: undefined }), level({ id: 'up', name: 'Мансарда', rooms: [{ id: 'z', name: 'Детская', at: rectAt([100, 100, 500, 400]) }], gaps: undefined, pts: [], panels: [] })]);
    render(<CabFlat p={{ ...p, cfg: { ...p.cfg, obj: 'house' } }} a={calcAll(p.lines, p.cfg)} />);
    tick();
    expect(screen.getByRole('heading', { name: 'Дом в 3D' })).toBeTruthy();
    const floors = within(screen.getByRole('group', { name: 'Этажи' }));
    expect(floors.getAllByRole('button').map(b => b.textContent)).toEqual(['Первый этаж', 'Мансарда']);
    fireEvent.click(floors.getByRole('button', { name: 'Мансарда' }));
    tick();
    expect(screen.getByRole('button', { name: 'Войти: Детская' })).toBeTruthy();
    expect(screen.getByText('Точек на плане ещё нет.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Изменить' })).toBeNull();
  });
});
