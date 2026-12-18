import { describe, it, expect, vi } from 'vitest';
import { act, render, fireEvent, screen } from '@testing-library/react';
import { PanelPane } from '../../ui/Side';
import { calcAll } from '../../core/calc';
import { defaultCfg, mkLine } from '../../core/templates';
import { cur, init, reducer } from '../../store/reducer';
import { sampleProject } from '../../core/project';
import type { Line } from '../../core/types';

const lines = (): Line[] => [
  mkLine('Свет', 'light', 10, [['Лампа', 100, 1]]),
  mkLine('Розетки', 'socket', 10, [['Чайник', 1500, 1]]),
  mkLine('Плита', 'power', 10, [['Плита', 5000, 1]])
];

const mods = () => Array.from(document.querySelectorAll<HTMLButtonElement>('button.dev[data-lid]'));

describe('Board', () => {
  it('renders interactive modules with status, phase and line ids', () => {
    const ls = lines();
    const a = calcAll(ls, { ...defaultCfg(), supply: 3 });
    render(<PanelPane a={a} onPick={() => undefined} onMove={() => undefined} />);
    expect(mods()).toHaveLength(3);
    expect(document.querySelector('.dev-in')).not.toBeNull();
    expect(mods()[0].className).toMatch(/is-(ok|warn|bad)/);
    expect(mods().every(m => m.getAttribute('data-ph'))).toBe(true);
    expect(a.devs.filter(d => d.lid).map(d => d.lid)).toEqual(ls.map(l => l.id));
  });
  it('picks a group on click', () => {
    const ls = lines();
    const a = calcAll(ls, defaultCfg());
    const onPick = vi.fn();
    render(<PanelPane a={a} onPick={onPick} />);
    fireEvent.click(mods()[1]);
    expect(onPick).toHaveBeenCalledWith(ls[1].id);
  });
  it('moves a group by dragging with a mouse', () => {
    const ls = lines();
    const a = calcAll(ls, defaultCfg());
    const onMove = vi.fn();
    render(<PanelPane a={a} onMove={onMove} />);
    const m = mods();
    const at = (el: Element) => vi.spyOn(document, 'elementFromPoint').mockReturnValue(el);
    fireEvent.pointerDown(m[0], { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 });
    at(m[2]);
    fireEvent.pointerMove(m[0], { pointerId: 1, pointerType: 'mouse', clientX: 80, clientY: 12 });
    expect(mods()[0].className).toContain('drag');
    expect(mods()[2].className).toContain('over');
    expect(document.querySelector('.pp-ghost')).not.toBeNull();
    fireEvent.pointerUp(m[2], { pointerId: 1, pointerType: 'mouse', clientX: 80, clientY: 12 });
    expect(onMove).toHaveBeenCalledWith(ls[0].id, ls[2].id);
    expect(mods()[0].className).not.toContain('drag');
    expect(document.querySelector('.pp-ghost')).toBeNull();
    fireEvent.pointerDown(m[1], { pointerId: 2, pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(m[1], { pointerId: 2, pointerType: 'mouse', clientX: 12, clientY: 11 });
    fireEvent.pointerUp(m[1], { pointerId: 2, pointerType: 'mouse', clientX: 12, clientY: 11 });
    expect(onMove).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });
  it('starts a touch drag only after a long press', () => {
    vi.useFakeTimers();
    const ls = lines();
    const a = calcAll(ls, defaultCfg());
    const onMove = vi.fn();
    render(<PanelPane a={a} onMove={onMove} />);
    const m = mods();
    fireEvent.pointerDown(m[0], { pointerId: 3, pointerType: 'touch', clientX: 10, clientY: 10 });
    fireEvent.pointerMove(m[0], { pointerId: 3, pointerType: 'touch', clientX: 10, clientY: 40 });
    act(() => { vi.advanceTimersByTime(500); });
    expect(mods()[0].className).not.toContain('drag');
    fireEvent.pointerDown(m[0], { pointerId: 4, pointerType: 'touch', clientX: 10, clientY: 10 });
    act(() => { vi.advanceTimersByTime(500); });
    expect(mods()[0].className).toContain('drag');
    vi.spyOn(document, 'elementFromPoint').mockReturnValue(m[1]);
    fireEvent.pointerMove(m[0], { pointerId: 4, pointerType: 'touch', clientX: 60, clientY: 10 });
    fireEvent.pointerUp(m[1], { pointerId: 4, pointerType: 'touch', clientX: 60, clientY: 10 });
    expect(onMove).toHaveBeenCalledWith(ls[0].id, ls[1].id);
    vi.restoreAllMocks();
    vi.useRealTimers();
  });
  it('asks before moving a group under the UZO of another room', () => {
    const ls = lines().map((l, i) => ({ ...l, zone: i === 2 ? 'Кухня' : 'Комнаты' }));
    const a = calcAll(ls, defaultCfg());
    const onMove = vi.fn();
    const onZone = vi.fn();
    render(<PanelPane a={a} onPick={() => undefined} onMove={onMove} onZone={onZone} />);
    const m = mods();
    fireEvent.keyDown(m.find(x => x.dataset.lid === ls[1].id) as Element, { key: 'ArrowRight', altKey: true });
    const ask = screen.getByRole('alertdialog');
    expect(ask.textContent).toContain('в помещение «Кухня»');
    expect(onMove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Перенести' }));
    expect(onMove).toHaveBeenCalledWith(ls[1].id, ls[2].id);
    expect(onZone).toHaveBeenCalledWith(ls[1].id, 'Кухня');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.keyDown(m.find(x => x.dataset.lid === ls[1].id) as Element, { key: 'ArrowRight', altKey: true });
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onMove).toHaveBeenCalledTimes(1);
  });
  it('shows what loses power when a UZO lever goes down', () => {
    const ls = lines().map((l, i) => ({ ...l, zone: i === 2 ? 'Кухня' : 'Комнаты' }));
    const a = calcAll(ls, defaultCfg());
    render(<PanelPane a={a} onPick={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Что отключится' }));
    const uzo = document.querySelector('button.dev-uzo') as HTMLElement;
    fireEvent.click(uzo);
    expect(uzo.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('.pp-out')?.textContent).toContain('Помещения: Комнаты');
    expect(document.querySelectorAll('button.dev.dead').length).toBeGreaterThan(1);
    fireEvent.click(screen.getByRole('button', { name: 'Включить всё' }));
    expect(document.querySelectorAll('button.dev.dead').length).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Готово' }));
    expect(document.querySelector('.pp-out')).toBeNull();
  });
  it('shows what a short circuit in a group trips, from the panel to the line end', () => {
    vi.useFakeTimers();
    const ls = lines().map((l, i) => ({ ...l, zone: i === 2 ? 'Кухня' : 'Комнаты' }));
    const a = calcAll(ls, defaultCfg());
    render(<PanelPane a={a} onPick={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'КЗ в группе' }));
    const g = document.querySelector('button.dev[data-lid="' + ls[0].id + '"]') as HTMLElement;
    expect(g.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelectorAll('button.dev.dead').length).toBe(0);
    act(() => { vi.advanceTimersByTime(3000); });
    expect(g.className).toContain('dead');
    fireEvent.change(screen.getByLabelText('Место КЗ'), { target: { value: '0' } });
    expect(document.querySelector('.pp-kz-res')?.textContent).toContain('Селективности нет');
    expect(document.querySelector('button.dev-in')?.className).toContain('kz-off');
    fireEvent.click(screen.getByRole('radio', { name: 'На корпус' }));
    act(() => { vi.advanceTimersByTime(3000); });
    expect(screen.getByRole('list', { name: /Цепочка аппаратов/ }).textContent).toContain('УЗО');
    fireEvent.click(document.querySelector('button.dev[data-lid="' + ls[1].id + '"]') as HTMLElement);
    expect((screen.getByLabelText('Группа') as HTMLSelectElement).value).toBe(ls[1].id);
    fireEvent.click(screen.getByRole('button', { name: 'Готово' }));
    expect(document.querySelector('.pp-kz')).toBeNull();
    vi.useRealTimers();
  });
  it('highlights the groups of a UZO', () => {
    const ls = lines().map((l, i) => ({ ...l, zone: i === 2 ? 'Кухня' : 'Комнаты' }));
    const a = calcAll(ls, defaultCfg());
    render(<PanelPane a={a} onPick={() => undefined} />);
    const uzo = document.querySelector('button.dev-uzo') as HTMLElement;
    fireEvent.click(uzo);
    expect(document.querySelector('.rail')?.className).toContain('dim');
    const rel = Array.from(document.querySelectorAll<HTMLElement>('button.dev.rel[data-lid]')).map(x => x.dataset.lid);
    const zone = a.devs.find(d => d.kind === 'uzo')?.zone;
    expect(rel).toEqual(a.devs.filter(d => d.lid && d.zone === zone).map(d => d.lid));
  });
  it('moves a group with Alt and arrows', () => {
    const ls = lines();
    const a = calcAll(ls, defaultCfg());
    const onMove = vi.fn();
    render(<PanelPane a={a} onMove={onMove} />);
    const m = mods();
    fireEvent.keyDown(m[1], { key: 'ArrowRight' });
    expect(onMove).not.toHaveBeenCalled();
    fireEvent.keyDown(m[1], { key: 'ArrowRight', altKey: true });
    expect(onMove).toHaveBeenLastCalledWith(ls[1].id, ls[2].id);
    fireEvent.keyDown(m[1], { key: 'ArrowLeft', altKey: true });
    expect(onMove).toHaveBeenLastCalledWith(ls[1].id, ls[0].id);
    fireEvent.keyDown(m[0], { key: 'ArrowLeft', altKey: true });
    fireEvent.keyDown(m[2], { key: 'ArrowRight', altKey: true });
    fireEvent.keyDown(m[1], { key: 'x', altKey: true });
    expect(onMove).toHaveBeenCalledTimes(2);
    const off = render(<PanelPane a={a} />);
    fireEvent.keyDown(off.container.querySelector('button.dev') as Element, { key: 'ArrowRight', altKey: true });
    expect(onMove).toHaveBeenCalledTimes(2);
  });
});

describe('moveLine', () => {
  const start = () => {
    const p = sampleProject();
    return init({ cur: p.id, list: [p] });
  };
  it('moves a line to the position of another one', () => {
    const s = start();
    const ids = cur(s).lines.map(l => l.id);
    const n = reducer(s, { t: 'moveLine', id: ids[0], to: ids[2] });
    expect(cur(n).lines.map(l => l.id)).toEqual([ids[2], ids[1], ids[0], ...ids.slice(3)]);
    const back = reducer(n, { t: 'moveLine', id: ids[0], to: ids[2] });
    expect(cur(back).lines.map(l => l.id)).toEqual(ids);
    const across = reducer(s, { t: 'moveLine', id: ids[0], to: ids[1] });
    expect(cur(across).lines.map(l => l.id)).toEqual([ids[1], ids[0], ...ids.slice(2)]);
  });
  it('ignores unknown ids and moves onto itself', () => {
    const s = start();
    const ids = cur(s).lines.map(l => l.id);
    expect(reducer(s, { t: 'moveLine', id: 'x', to: ids[1] })).toBe(s);
    expect(reducer(s, { t: 'moveLine', id: ids[0], to: 'x' })).toBe(s);
    expect(reducer(s, { t: 'moveLine', id: ids[1], to: ids[1] })).toBe(s);
  });
  it('draws combs, group wires and RCD type marks, and hides them under the cover', () => {
    const ls = lines().map((l, i) => ({ ...l, zone: i === 2 ? 'Кухня' : 'Комнаты' }));
    const a = calcAll(ls, defaultCfg());
    render(<PanelPane a={a} onPick={() => undefined} />);
    expect(document.querySelectorAll('.rail .comb')).toHaveLength(1);
    expect(document.querySelectorAll('.rail .wires .w-c').length).toBe(3);
    expect(Array.from(document.querySelectorAll('.rail .dev-uzo .f-tyt')).every(x => /^(A|AC)$/.test(x.textContent ?? ''))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Поставить крышку' }));
    expect(document.querySelector('.rail')?.className).toContain('lid');
    expect(document.querySelectorAll('.rail .comb, .rail .wires')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Снять крышку' }));
    expect(document.querySelectorAll('.rail .comb')).toHaveLength(1);
  });
});
