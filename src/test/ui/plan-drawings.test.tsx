import { useLayoutEffect, useReducer } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { FloorPlan } from '../../ui/floorplan/FloorPlan';
import { PrintDoc } from '../../ui/PrintDoc';
import { WorkSheet } from '../../ui/WorkSheet';
import { WallArt, wallFrame } from '../../ui/floorplan/WallArt';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { roomLine } from '../../core/templates';
import { MAX_LINES } from '../../core/limits';
import type { Cfg, Line, Project } from '../../core/types';
import type { PlanLevel, PlanPoint } from '../../core/planpoints';
import type { Rect } from '../../core/roomplan';
import { rectAt } from '../../core/roomplan';
import { blankLevel } from '../../core/floorplan';
import { roomViews } from '../../core/wallview';
import type { State } from '../../store/reducer';
import { reducer } from '../../store/reducer';
import { currentToast } from '../../ui/toast';
import { change, toastText } from './util';
import { sample } from '../demo';

const nop = () => undefined;
const sockets = () => ({ ...roomLine('Розетки: кухня', 'socket', 8, 'Кухня', [['Чайник', 2200, 1]], { lenTyp: true }), id: 'a' });
const room = (id: string, name: string, box: Rect) => ({ id, name, at: rectAt(box) });
const pt = (id: string, x: number, y: number, more: Partial<PlanPoint> = {}): PlanPoint => ({ id, k: 's', line: 'a', x, y, ...more });
const flat = (more: Partial<PlanLevel> = {}): PlanLevel => ({
  ...blankLevel('lv', 'Квартира', 10, 10),
  rooms: [room('k', 'Кухня', [100, 100, 500, 400]), room('b', 'Спальня', [520, 100, 900, 400])],
  gaps: [{ id: 'd1', k: 'door', x: 200, y: 410, w: 80 }, { id: 'd2', k: 'door', x: 600, y: 410, w: 80 }],
  panels: [{ board: '', x: 100, y: 250 }],
  pts: [pt('p1', 300, 100), pt('p2', 200, 400, { h: 1100, t: 'Чайник' }), pt('p3', 300, 250)],
  ...more
});
const project = (lines: Line[], lv: PlanLevel | null, cfg: Partial<Cfg> = {}): Project => {
  const p = newProject({ ...sample(), lines }, 'Кирова 5');
  return { ...p, lines, cfg: { ...p.cfg, ...cfg }, ...(lv ? { plan: { levels: [lv] } } : {}) };
};

let last: Project;

function Host({ p, onPrint = nop }: { p: Project; onPrint?: (m: string) => void }) {
  const [s, dispatch] = useReducer(reducer, { list: [p], cur: p.id, sel: p.lines[0]?.id ?? null } as unknown as State);
  const now = s.list.find(x => x.id === s.cur) as Project;
  useLayoutEffect(() => { last = now; }, [now]);
  return <FloorPlan open onClose={nop} p={now} a={calcAll(now.lines, now.cfg)} sel={s.sel} dispatch={dispatch} onPrint={onPrint} />;
}

const mode = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const wall = () => within(screen.getByRole('region', { name: 'Стена на чертеже' }));
const rows = () => wall().getAllByRole('row').slice(1).map(r => within(r).getAllByRole('cell').map(c => c.textContent));

describe('чертежи стен', () => {
  it('показывают размеры точек от углов и пола, выбор стены и комнаты', () => {
    render(<Host p={project([sockets()], flat())} />);
    mode('Чертежи');
    expect(wall().getByRole('heading', { name: 'Кухня, стена 1' })).toBeTruthy();
    expect(rows()).toContainEqual(['01', 'Розетка', '200', '200', '30']);
    press(/^Стена 3, внизу на плане/);
    expect(rows()).toEqual([['01', 'Чайник', '300', '100', '110']]);
    expect(wall().getByText(/Проходит через дверь, выберите другое место/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Стена 2.*точек нет/ })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Помещение'), { target: { value: 'b' } });
    expect(wall().getByText('На этой стене нет точек и щитка.')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Точки не у стены' })).getByText('01 Розетка')).toBeTruthy();
  });

  it('высота меняется нажатием на точку и сразу видна на чертеже', () => {
    render(<Host p={project([sockets()], flat())} />);
    mode('Чертежи');
    press(/^Розетка, группа 01, 200 см от левого угла, 30 см от пола/);
    change(screen.getByLabelText('Высота от пола, см'), '95');
    expect(last.plan?.levels[0].pts[0].h).toBe(950);
    expect(rows()).toContainEqual(['01', 'Розетка', '200', '200', '95']);
    press(/^Стена 4/);
    press(/^Щиток, 150 см от левого угла/);
    expect(screen.getByLabelText('Высота ввода кабелей от пола, см')).toBeTruthy();
  });

  it('открываются на стене с выбранной точкой', () => {
    render(<Host p={project([sockets()], flat())} />);
    press('Розетка, группа 01, Чайник');
    mode('Чертежи');
    expect(wall().getByRole('heading', { name: 'Кухня, стена 3' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Чайник, группа 01, 300 см/ }).getAttribute('aria-pressed')).toBe('true');
  });

  it('при открытой проводке говорят про кабель по стене, а не про штробы', () => {
    render(<Host p={project([sockets()], flat(), { method: 'open' })} />);
    mode('Чертежи');
    expect(wall().getByRole('heading', { name: 'Кабель по стене' })).toBeTruthy();
    expect(wall().queryByText('Штробы')).toBeNull();
  });

  it('без комнат и без масштаба ведут в «Стены», печатать нечего', () => {
    const { unmount } = render(<Host p={project([sockets()], flat({ rooms: undefined, gaps: undefined }))} />);
    mode('Чертежи');
    expect(screen.getByText(/Обведите комнаты, и здесь появится/)).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Печать чертежей' }).disabled).toBe(true);
    press('Открыть «Стены»');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Стены' }).checked).toBe(true);
    unmount();
    render(<Host p={project([sockets()], flat({ cal: undefined }))} />);
    mode('Чертежи');
    expect(screen.getByText(/Задайте масштаб плана/)).toBeTruthy();
  });

  it('печатаются по комнатам: только стены с точками, на бумаге номера групп как в документах', () => {
    const print = vi.fn();
    const p = project([sockets()], flat());
    const { unmount } = render(<Host p={p} onPrint={print} />);
    mode('Чертежи');
    press('Печать чертежей');
    expect(print).toHaveBeenCalledWith('walls');
    unmount();
    const doc = render(<PrintDoc p={p} a={calcAll(p.lines, p.cfg)} mode="walls" />).container;
    expect([...doc.querySelectorAll('h1')].map(h => h.textContent)).toEqual(['Чертежи стен: Кухня']);
    expect([...doc.querySelectorAll('h2')].map(h => h.textContent?.slice(0, 7))).toEqual(['Стена 1', 'Стена 3', 'Стена 4']);
    expect(doc.textContent).toContain('Г1');
    expect(doc.textContent).toContain('Не у стены, размеров на чертежах нет: Г1 розетка');
  });

  it('есть в документах «Приёмки», только когда есть что чертить', () => {
    const show = (p: Project) => render(<WorkSheet open onClose={nop} p={p} a={calcAll(p.lines, p.cfg)} dispatch={nop} tab="docs" onAdd={nop} onPrint={nop} />);
    const { unmount } = show(project([sockets()], flat()));
    const more = screen.queryByRole('button', { name: /^Ещё \d+ документ/ });
    if (more) fireEvent.click(more);
    expect(screen.getAllByText('Чертежи стен').length).toBeGreaterThan(0);
    unmount();
    show(project([sockets()], flat({ rooms: undefined })));
    expect(document.body.textContent?.toLowerCase()).not.toContain('чертежи стен');
    const p = project([sockets()], null);
    expect(render(<PrintDoc p={p} a={calcAll(p.lines, p.cfg)} mode="walls" />).container.textContent).toContain('Чертежей пока нет');
  });

  it('длинная стена на узком экране не сжимается, а прокручивается', () => {
    const plan = { levels: [flat()] };
    const v = roomViews(plan, 0, [sockets()]).rooms[0].walls[0];
    const long = wallFrame({ ...v, len: 9000 }, 360, 300, true);
    expect(long.w).toBeGreaterThan(600);
    expect(wallFrame({ ...v, len: 9000 }, 360, 300).w).toBe(360);
    const cut = { x1: 500, h1: 2700, x2: 2500, h2: 2700, n: 3, lines: ['a', 'b'] };
    const { container } = render(<WallArt v={{ ...v, cuts: [cut], gaps: [{ id: 'w', k: 'win', x: 1000, w: 1400, low: 900, top: 2300 }] }} f={wallFrame(v, 900, 500)} typeOf={() => 'socket'} />);
    expect(container.textContent).toContain('×3');
    expect(container.textContent).toContain('Окно 140');
  });
});

describe('группы с плана', () => {
  const box = () => within(screen.getByRole('region', { name: 'Точки по комнатам' }));
  const empty = () => flat({ pts: [], panels: [] });

  it('в пустом проекте создаются вместе с точками и возвращаются одним нажатием', () => {
    render(<Host p={project([], empty())} />);
    expect(box().getByText(/В проекте ещё нет групп/)).toBeTruthy();
    fireEvent.click(box().getByLabelText(/^Варочная панель/));
    press('Создать группы и расставить точки');
    expect(last.lines.some(l => l.type === 'power' && l.zone === 'Кухня')).toBe(true);
    expect(last.lines.filter(l => l.type !== 'power').length).toBeGreaterThanOrEqual(3);
    expect(last.plan?.levels[0].pts.length).toBeGreaterThan(5);
    expect(toastText()).toMatch(/^Добавлено \d+ групп.*, поставлено \d+ точ/);
    act(() => currentToast()?.run?.());
    expect(last.lines).toEqual([]);
    expect(last.plan?.levels[0].pts).toEqual([]);
    expect(box().getByText(/В проекте ещё нет групп/)).toBeTruthy();
  });

  it('недостающие группы предлагаются после расстановки, свои группы не меняются', () => {
    render(<Host p={project([sockets()], empty())} />);
    expect(box().queryByRole('button', { name: 'Создать недостающие группы' })).toBeNull();
    press('Расставить точки');
    expect(box().getByText(/Нет группы света/)).toBeTruthy();
    press('Создать недостающие группы');
    expect(last.lines[0]).toMatchObject({ id: 'a', name: 'Розетки: кухня' });
    expect(last.lines.length).toBeGreaterThan(1);
    expect(box().queryByText(/Нет группы/)).toBeNull();
    expect(box().queryByRole('button', { name: 'Создать недостающие группы' })).toBeNull();
  });

  it('предел числа групп называется, проект не меняется', () => {
    const many = Array.from({ length: MAX_LINES }, (_v, i) => ({ ...roomLine('Насос ' + i, 'power', 5, 'Подвал', []), id: 'n' + i }));
    render(<Host p={project(many, empty())} />);
    press('Расставить точки');
    press('Создать недостающие группы');
    expect(toastText()).toContain('до ' + MAX_LINES + ' групп');
    expect(last.lines).toHaveLength(MAX_LINES);
  });
});
