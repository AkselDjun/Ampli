import { useLayoutEffect, useReducer } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { FloorPlan } from '../../ui/floorplan/FloorPlan';
import { LineCards } from '../../ui/LineCards';
import { GroupList } from '../../ui/GroupList';
import { PrintDoc } from '../../ui/PrintDoc';
import { assumptionsOf } from '../../ui/Assumptions';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { roomLine } from '../../core/templates';
import type { Line, Project } from '../../core/types';
import type { PlanLevel, SitePlan } from '../../core/planpoints';
import { blankLevel } from '../../core/floorplan';
import type { State } from '../../store/reducer';
import { reducer } from '../../store/reducer';
import { currentToast } from '../../ui/toast';
import { change, toastText } from './util';
import { sample } from '../demo';

const project = (lines: Line[], more: Partial<Project> = {}): Project => ({ ...newProject({ ...sample(), lines }, 'Кирова 5'), lines, ...more });
const light = () => roomLine('Свет', 'light', 9, 'Комнаты', [['Люстра', 60, 1]], { lenTyp: true });
const sockets = () => roomLine('Розетки: кухня', 'socket', 8, 'Кухня', [['Чайник', 2200, 1]], { lenTyp: true });
const oven = () => roomLine('Духовой шкаф', 'power', 7, 'Кухня', [['Духовой шкаф', 3500, 1]]);

const nop = () => undefined;

let last: Project;

function Host({ p, onPrint = nop }: { p: Project; onPrint?: (m: string) => void }) {
  const [s, dispatch] = useReducer(reducer, { list: [p], cur: p.id, sel: p.lines[0]?.id ?? null } as unknown as State);
  const now = s.list.find(x => x.id === s.cur) as Project;
  useLayoutEffect(() => { last = now; }, [now]);
  return <FloorPlan open onClose={nop} p={now} a={calcAll(now.lines, now.cfg)} sel={s.sel} dispatch={dispatch} onPrint={onPrint} />;
}

const stage = (): HTMLElement => document.querySelector('.pl-stage') as HTMLElement;
const tap = (x: number, y: number) => {
  fireEvent.pointerDown(stage(), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y });
  fireEvent.pointerUp(stage(), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y });
};
const at = (x: number, y: number): [number, number] => [120 + (x / 10) * 560, 20 + (y / 10) * 560];
const tool = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const sheet = (more: Partial<PlanLevel> = {}): PlanLevel => ({ ...blankLevel('lv', 'Квартира', 10, 10), ...more });
const withPlan = (lines: Line[], plan: SitePlan): Project => project(lines, { plan });
const side = () => within(screen.getByRole('complementary', { name: 'Настройки плана и группы' }));

describe('план квартиры', () => {
  it('открывает чистый лист по размерам и не принимает пустые и вытянутые', () => {
    render(<Host p={project([light()])} />);
    press('Открыть чистый лист');
    expect(screen.getAllByText('Впишите размер в метрах')).toHaveLength(2);
    change(screen.getByLabelText('Ширина, м'), '60');
    change(screen.getByLabelText('Длина, м'), '6');
    press('Открыть чистый лист');
    expect(toastText()).toContain('слишком вытянут');
    change(screen.getByLabelText('Ширина, м'), '10');
    change(screen.getByLabelText('Длина, м'), '8,5');
    press('Открыть чистый лист');
    expect(last.plan?.levels[0]).toMatchObject({ name: 'Квартира', ratio: 0.85, cal: [0, 0, 1000, 0, 10000] });
    expect(screen.getByText('Нажмите на место, где стоит главный щиток')).toBeTruthy();
  });

  it('ведёт по порядку: щиток, точка группы, длина попадает в расчёт', () => {
    render(<Host p={withPlan([light(), oven()], { levels: [sheet()] })} />);
    expect((screen.getByRole('radio', { name: 'Щиток' }) as HTMLInputElement).checked).toBe(true);
    tap(...at(1, 1));
    expect(last.plan?.levels[0].panels).toEqual([{ board: '', x: 100, y: 100 }]);
    expect((screen.getByRole('radio', { name: 'Светильник' }) as HTMLInputElement).checked).toBe(true);
    tap(...at(5, 4));
    expect(last.lines[0]).toMatchObject({ len: 8.2, byPlan: { l: 1, br: [] } });
    expect(last.lines[0].lenTyp).toBeUndefined();
    expect(side().getByText('Светильник, группа 01')).toBeTruthy();
    expect(document.querySelector('.foot-st')?.textContent).toBe('Длины по плану: 1 из 2 групп');
  });

  it('у силовой группы подписывает точку прибором, а вписанную длину не меняет без спроса', () => {
    const l = oven();
    render(<Host p={withPlan([l], { levels: [sheet({ panels: [{ board: '', x: 100, y: 100 }], pts: [{ id: 'q', k: 'o', line: l.id, x: 500, y: 400 }] })] })} />);
    expect(last.lines[0].byPlan).toBeUndefined();
    expect(side().getByText(/В проекте длина вписана вручную: 7/)).toBeTruthy();
    press('Взять с плана');
    expect(last.lines[0]).toMatchObject({ len: 10.6, byPlan: { o: 1 } });
    expect(toastText()).toBe('Длина взята с плана');
    tap(...at(8, 8));
    expect(last.plan?.levels[0].pts[1]).toMatchObject({ k: 'o', t: 'Духовой шкаф' });
    expect(last.lines[0].byPlan?.box).toBe(true);
  });

  it('меняет вид, высоту, число постов и подпись точки, а неверную высоту не записывает', () => {
    const l = sockets();
    render(<Host p={withPlan([l, light()], { levels: [sheet({ panels: [{ board: '', x: 100, y: 100 }], pts: [{ id: 'q', k: 's', line: l.id, x: 500, y: 400 }] })] })} />);
    press(/^Розетка, группа 01/);
    const height = side().getByLabelText('Высота от пола, см');
    change(height, '110');
    expect(last.plan?.levels[0].pts[0].h).toBe(1100);
    change(height, '900');
    expect(last.plan?.levels[0].pts[0].h).toBe(1100);
    expect(side().getByText(/Это выше потолка/)).toBeTruthy();
    change(height, '');
    expect(last.plan?.levels[0].pts[0].h).toBeUndefined();
    change(side().getByLabelText('Подпись'), 'Чайник');
    change(side().getByLabelText('Постов в рамке, шт'), '3');
    expect(last.plan?.levels[0].pts[0]).toMatchObject({ t: 'Чайник', n: 3 });
    change(side().getByLabelText('Что стоит'), 'w');
    change(side().getByLabelText('Группа'), last.lines[1].id);
    expect(last.plan?.levels[0].pts[0]).toMatchObject({ k: 'w', line: last.lines[1].id });
    expect(last.lines[0].byPlan).toBeUndefined();
    expect(last.lines[0].lenTyp).toBe(true);
  });

  it('двигает точку стрелками, удаляет клавишей и возвращает её', () => {
    const l = sockets();
    render(<Host p={withPlan([l], { levels: [sheet({ panels: [{ board: '', x: 100, y: 100 }], pts: [{ id: 'q', k: 's', line: l.id, x: 500, y: 400 }] })] })} />);
    const mk = screen.getByRole('button', { name: /^Розетка, группа 01/ });
    fireEvent.keyDown(mk, { key: 'ArrowRight' });
    fireEvent.keyDown(mk, { key: 'ArrowDown', shiftKey: true });
    expect(last.plan?.levels[0].pts[0]).toMatchObject({ x: 505, y: 450 });
    mk.focus();
    fireEvent.keyDown(mk, { key: 'Delete' });
    expect(document.activeElement).toBe(document.querySelector('.fp-main'));
    expect(last.plan?.levels[0].pts).toEqual([]);
    expect(toastText()).toBe('Точка удалена');
    act(() => currentToast()?.run?.());
    expect(last.plan?.levels[0].pts[0]).toMatchObject({ x: 505, y: 450 });
    expect(last.lines[0].byPlan?.s).toBe(1);
  });

  it('перетаскивает точку мышью и показывает метры на ходу', () => {
    const l = sockets();
    render(<Host p={withPlan([l], { levels: [sheet({ panels: [{ board: '', x: 100, y: 100 }], pts: [{ id: 'q', k: 's', line: l.id, x: 500, y: 400 }] })] })} />);
    const mk = screen.getByRole('button', { name: /^Розетка, группа 01/ });
    const [x, y] = at(5, 4);
    fireEvent.pointerDown(mk, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y });
    fireEvent.pointerMove(stage(), { pointerId: 1, pointerType: 'mouse', clientX: x + 112, clientY: y });
    expect(document.querySelector('.pl-live')?.textContent).toMatch(/^01: 12,6.м кабеля$/);
    expect(last.plan?.levels[0].pts[0].x).toBe(500);
    fireEvent.pointerUp(stage(), { pointerId: 1, pointerType: 'mouse', clientX: x + 112, clientY: y });
    expect(last.plan?.levels[0].pts[0]).toMatchObject({ x: 700, y: 400 });
    expect(document.querySelector('.pl-live')).toBeNull();
  });

  it('пальцем двигает только выбранную точку, иначе сдвигает план', () => {
    const l = sockets();
    render(<Host p={withPlan([l], { levels: [sheet({ panels: [{ board: '', x: 100, y: 100 }], pts: [{ id: 'q', k: 's', line: l.id, x: 500, y: 400 }] })] })} />);
    const mk = screen.getByRole('button', { name: /^Розетка, группа 01/ });
    const [x, y] = at(5, 4);
    const swipe = () => {
      fireEvent.pointerDown(mk, { pointerId: 1, pointerType: 'touch', button: 0, clientX: x, clientY: y });
      fireEvent.pointerMove(stage(), { pointerId: 1, pointerType: 'touch', clientX: x + 56, clientY: y });
      fireEvent.pointerUp(stage(), { pointerId: 1, pointerType: 'touch', clientX: x + 56, clientY: y });
    };
    swipe();
    expect(last.plan?.levels[0].pts[0].x).toBe(500);
    press('Весь план');
    fireEvent.pointerDown(mk, { pointerId: 1, pointerType: 'touch', button: 0, clientX: x, clientY: y });
    fireEvent.pointerUp(stage(), { pointerId: 1, pointerType: 'touch', clientX: x, clientY: y });
    expect(mk.getAttribute('aria-pressed')).toBe('true');
    swipe();
    expect(last.plan?.levels[0].pts[0].x).toBe(600);
  });

  it('ставит масштаб по отрезку и правит его длину', () => {
    render(<Host p={withPlan([light()], { levels: [{ ...sheet(), cal: undefined, img: 'pic' }] })} />);
    expect(screen.getByText(/Нажмите на начало отрезка/)).toBeTruthy();
    tap(...at(1, 1));
    expect(screen.getByText('Теперь нажмите на конец отрезка')).toBeTruthy();
    tap(...at(6, 1));
    change(screen.getByLabelText('Длина отрезка, м'), '0,1');
    press('Сохранить масштаб');
    expect(document.activeElement).toBe(screen.getByLabelText('Длина отрезка, м'));
    change(screen.getByLabelText('Длина отрезка, м'), '4,2');
    press('Сохранить масштаб');
    expect(last.plan?.levels[0].cal).toEqual([100, 100, 600, 100, 4200]);
    expect((screen.getByRole('radio', { name: 'Щиток' }) as HTMLInputElement).checked).toBe(true);
    tool('Масштаб');
    change(screen.getByLabelText('Длина отрезка, м'), '5');
    expect(last.plan?.levels[0].cal?.[4]).toBe(5000);
  });

  it('добавляет второй этаж, просит стояк на обоих и удаляет этаж с возвратом', () => {
    const l = sockets();
    render(<Host p={withPlan([l], { levels: [sheet({ panels: [{ board: '', x: 100, y: 100 }] })] })} />);
    press('Добавить этаж');
    change(screen.getByLabelText('Ширина, м'), '10');
    change(screen.getByLabelText('Длина, м'), '10');
    press('Открыть чистый лист');
    expect(last.plan?.levels.map(q => q.name)).toEqual(['Этаж 1', 'Этаж 2']);
    expect(screen.getByText(/Нажмите на место стояка/)).toBeTruthy();
    tap(...at(1, 1));
    tap(...at(5, 5));
    expect(last.lines[0].byPlan).toBeUndefined();
    expect(side().getAllByText(/нет стояка: Этаж 1/).length).toBeGreaterThan(0);
    press('Этаж 1');
    tap(...at(1, 1));
    expect(last.lines[0].byPlan?.s).toBe(1);
    press('Этаж 2');
    press('Удалить «Этаж 2»');
    press('Удалить этаж и 1 точку?');
    expect(last.plan?.levels).toHaveLength(1);
    expect(last.lines[0].byPlan).toBeUndefined();
    act(() => currentToast()?.run?.());
    expect(last.plan?.levels).toHaveLength(2);
    expect(last.lines[0].byPlan?.s).toBe(1);
  });

  it('соединяет точки шлейфом и меняет прокладку на пол', () => {
    const l = sockets();
    const pts = [200, 500, 800].map((x, i) => ({ id: 'q' + i, k: 's' as const, line: l.id, x, y: 100 }));
    render(<Host p={withPlan([l], { levels: [sheet({ panels: [{ board: '', x: 100, y: 100 }], pts })] })} />);
    const was = last.lines[0];
    expect(was.byPlan?.box).toBe(true);
    fireEvent.click(side().getByRole('radio', { name: 'Шлейфом' }));
    expect(last.lines[0].byPlan?.box).toBeUndefined();
    expect(last.plan?.loops).toEqual([l.id]);
    fireEvent.click(within(side().getByRole('radiogroup', { name: /^Розеточные/ })).getByRole('radio', { name: 'По полу' }));
    expect(last.plan?.way).toBe('floor');
    expect(Number(last.lines[0].len)).toBeLessThan(Number(was.len) + (was.byPlan?.br ?? []).reduce((s, m) => s + m, 0));
  });

  it('ведёт отдельную группу вдоль стен, остальные по потолку, и зовёт обвести комнаты', () => {
    const l = sockets();
    const rooms = [{ id: 'r', name: 'Кухня', at: [100, 100, 900, 100, 900, 900, 100, 900] }];
    const pts = [{ id: 'q', k: 's' as const, line: l.id, x: 900, y: 500 }];
    const panels = [{ board: '', x: 100, y: 500 }];
    const own = () => within(side().getByRole('radiogroup', { name: 'Кабель этой группы' }));
    const { unmount } = render(<Host p={withPlan([l], { levels: [sheet({ panels, pts, rooms })] })} />);
    const was = Number(last.lines[0].len);
    fireEvent.click(own().getByRole('radio', { name: 'Вдоль стен' }));
    expect(last.plan).toMatchObject({ ways: { [l.id]: 'wall' } });
    expect(last.plan?.way).toBeUndefined();
    expect(Number(last.lines[0].len)).toBeCloseTo(was + 8);
    expect(side().queryByText(/посчитана напрямик/)).toBeNull();
    fireEvent.click(own().getByRole('radio', { name: 'По потолку' }));
    expect(last.plan?.ways).toBeUndefined();
    unmount();
    render(<Host p={withPlan([l], { levels: [sheet({ panels, pts })], way: 'wall' })} />);
    expect(side().getByText(/посчитана напрямик/)).toBeTruthy();
    press('Обвести комнаты');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Стены' }).checked).toBe(true);
  });

  it('у группы света способа прокладки нет', () => {
    render(<Host p={withPlan([light()], { levels: [sheet({ panels: [{ board: '', x: 100, y: 100 }], pts: [] })] })} />);
    expect(side().queryByRole('radiogroup', { name: 'Кабель этой группы' })).toBeNull();
  });

  it('коробку в подобранном месте можно сдвинуть стрелками и вернуть обратно', () => {
    const l = sockets();
    const pts = [[500, 200], [700, 600]].map(([x, y], i) => ({ id: 'q' + i, k: 's' as const, line: l.id, x, y }));
    render(<Host p={withPlan([l], { levels: [sheet({ panels: [{ board: '', x: 100, y: 100 }], pts })] })} />);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Коробка, место подобрано, группа 01' }), { key: 'ArrowRight', shiftKey: true });
    expect(last.plan?.levels[0].boxes).toEqual([{ line: l.id, x: 550, y: 200 }]);
    fireEvent.click(screen.getByRole('button', { name: 'Коробка, группа 01' }));
    press('Вернуть подобранное место');
    expect(last.plan?.levels[0].boxes).toEqual([]);
  });

  it('поворачивает лист вместе с точками и меняет название и потолок', () => {
    const l = sockets();
    render(<Host p={withPlan([l], { levels: [{ ...blankLevel('lv', 'Квартира', 10, 5), panels: [{ board: '', x: 100, y: 100 }], pts: [{ id: 'q', k: 's', line: l.id, x: 500, y: 400 }] }] })} />);
    const len = last.lines[0].len;
    press('Повернуть на 90°');
    expect(last.plan?.levels[0].ratio).toBe(2);
    expect(last.lines[0].len).toBe(len);
    change(screen.getByLabelText('Название плана'), 'Студия');
    change(screen.getByLabelText('Высота потолка, см'), '300');
    expect(last.plan?.levels[0]).toMatchObject({ name: 'Студия', ceil: 3000 });
    expect(Number(last.lines[0].len)).toBeGreaterThan(Number(len));
    change(screen.getByLabelText('Название плана'), '');
    expect(last.plan?.levels[0].name).toBe('Студия');
  });

  it('удаляет план вторым нажатием, длины остаются типовыми, и всё можно вернуть', () => {
    const l = sockets();
    render(<Host p={withPlan([l], { levels: [sheet({ panels: [{ board: '', x: 100, y: 100 }], pts: [{ id: 'q', k: 's', line: l.id, x: 500, y: 400 }] })] })} />);
    const len = last.lines[0].len;
    press('Удалить план');
    press('Удалить план и все точки?');
    expect(last.plan).toBeUndefined();
    expect(last.lines[0]).toMatchObject({ len, lenTyp: true });
    act(() => currentToast()?.run?.());
    expect(last.lines[0].byPlan?.s).toBe(1);
  });

  it('объясняет, что поставить нельзя, и печатает только непустой план', () => {
    const print = vi.fn();
    render(<Host p={withPlan([], { levels: [sheet({ panels: [{ board: '', x: 100, y: 100 }] })] })} onPrint={print} />);
    tool('Розетка');
    tap(...at(5, 5));
    expect(toastText()).toBe('Сначала добавьте группу');
    press('Напечатать план');
    expect(print).toHaveBeenCalledWith('plan');
  });

  it('когда снимок остался на другом устройстве, точки целы и снимок можно приложить', async () => {
    const l = sockets();
    render(<Host p={withPlan([l], { levels: [{ ...sheet({ panels: [{ board: '', x: 100, y: 100 }], pts: [{ id: 'q', k: 's', line: l.id, x: 500, y: 400 }] }), img: 'gone' }] })} />);
    expect(await screen.findByText(/Снимок плана остался на другом устройстве/)).toBeTruthy();
    press('Приложить снимок');
    expect(screen.getByRole('heading', { name: 'Снимок плана квартиры' })).toBeTruthy();
    press('Вернуться к плану');
    expect(last.lines[0].byPlan?.s).toBe(1);
  });

  it('расставляет точки по комнатам, называет нехватку и возвращает как было', () => {
    const rooms = [
      { id: 'a', name: 'Гостиная', at: [10, 10, 400, 10, 400, 400, 10, 400] },
      { id: 'b', name: 'Помещение 2', at: [420, 10, 800, 10, 800, 400, 420, 400] }
    ];
    const gaps = [{ id: 'g', k: 'door' as const, x: 200, y: 405, w: 80 }];
    render(<Host p={withPlan([light(), sockets()], { levels: [sheet({ rooms, gaps })] })} />);
    press('Расставить точки');
    expect(last.plan?.levels[0].pts.map(q => q.k)).toEqual(['l', 'w']);
    expect(toastText()).toContain('Поставлено 2 точки, помещений: 1');
    const box = within(side().getByRole('region', { name: 'Точки по комнатам' }));
    expect(box.getAllByRole('listitem').map(x => x.textContent)).toEqual(['Назовите помещение, чтобы Ampli понял, что в нём ставить: Помещение 2', 'Нет группы розеток: Гостиная']);
    act(() => currentToast()?.run?.());
    expect(last.plan?.levels[0].pts).toEqual([]);
    expect(box.queryAllByRole('listitem')).toHaveLength(0);
    press('Расставить точки');
    press('Расставить точки');
    expect(toastText()).toContain('Новых точек нет');
  });

  it('возврат расстановки возвращает и прежние длины', () => {
    const rooms = [{ id: 'a', name: 'Гостиная', at: [10, 10, 400, 10, 400, 400, 10, 400] }];
    const l = { ...light(), len: 23 };
    render(<Host p={withPlan([l], { levels: [sheet({ rooms, panels: [{ board: '', x: 500, y: 10 }] })] })} />);
    expect(last.lines[0].len).toBe(23);
    press('Расставить точки');
    expect(last.lines[0].byPlan?.l).toBe(1);
    expect(last.lines[0].len).not.toBe(23);
    act(() => currentToast()?.run?.());
    expect(last.lines[0]).toMatchObject({ len: 23, lenTyp: true });
    expect(last.lines[0].byPlan).toBeUndefined();
  });

  it('следующая правка плана убирает «Вернуть», чтобы он не отменил её вместе с прежней', () => {
    const l = sockets();
    render(<Host p={withPlan([l], { levels: [sheet({ panels: [{ board: '', x: 100, y: 100 }], pts: [{ id: 'q', k: 's', line: l.id, x: 500, y: 400 }] })] })} />);
    fireEvent.keyDown(screen.getByRole('button', { name: /^Розетка, группа 01/ }), { key: 'Delete' });
    expect(toastText()).toBe('Точка удалена');
    tool('Розетка');
    tap(...at(8, 8));
    expect(currentToast()).toBeNull();
    expect(last.plan?.levels[0].pts).toHaveLength(1);
  });

  it('коробка, которая встаёт на место точки, показана рядом и не закрывает её', () => {
    const l = sockets();
    const pts = [300, 500, 700].map((x, k) => ({ id: 'q' + k, k: 's' as const, line: l.id, x, y: 400 }));
    render(<Host p={withPlan([l], { levels: [sheet({ panels: [{ board: '', x: 500, y: 100 }], pts })] })} />);
    fireEvent.click(screen.getAllByRole('button', { name: /^Розетка, группа 01/ })[1]);
    const at = (name: RegExp, k = 0) => screen.getAllByRole('button', { name })[k].style.left;
    expect(at(/^Розетка, группа 01/, 1)).toBe('50%');
    expect(parseFloat(at(/^Коробка/))).toBeGreaterThan(51);
  });

  it('берёт с плана длины всех групп сразу и возвращает вписанные', () => {
    const lines = [{ ...oven(), len: 7 }, { ...oven(), len: 9 }, sockets()];
    const pts = lines.map((l, k) => ({ id: 'q' + k, k: 'o' as const, line: l.id, x: 300 + k * 100, y: 400 }));
    render(<Host p={withPlan(lines, { levels: [sheet({ panels: [{ board: '', x: 100, y: 100 }], pts })] })} />);
    expect(side().getByText(/^У 2 групп длина вписана вручную/)).toBeTruthy();
    press('Взять с плана у всех');
    expect(last.lines.every(l => l.byPlan)).toBe(true);
    expect(toastText()).toBe('Длины взяты с плана: 2 группы');
    expect(screen.queryByRole('button', { name: 'Взять с плана у всех' })).toBeNull();
    act(() => currentToast()?.run?.());
    expect(last.lines.map(l => l.len).slice(0, 2)).toEqual([7, 9]);
    expect(last.lines[2].byPlan).toBeDefined();
  });

  it('размер комнаты вписывается посимвольно и не сдвигает дверь, а угол обновляет поле', () => {
    const rooms = [{ id: 'a', name: 'Гостиная', at: [100, 100, 600, 100, 600, 500, 100, 500] }];
    const gaps = [{ id: 'g', k: 'door' as const, x: 500, y: 500, w: 80 }];
    render(<Host p={withPlan([light()], { levels: [sheet({ rooms, gaps })] })} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Стены' }));
    press(/^Гостиная/);
    const width = side().getByLabelText<HTMLInputElement>('Ширина, м');
    fireEvent.focus(width);
    change(width, '3');
    change(width, '3,');
    change(width, '5,5');
    fireEvent.blur(width);
    expect(last.plan?.levels[0].rooms?.[0].at.slice(0, 4)).toEqual([100, 100, 650, 100]);
    expect(last.plan?.levels[0].gaps?.[0].x).toBe(500);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Угол 3, Гостиная' }), { key: 'ArrowRight', shiftKey: true });
    expect(width.value).toBe('6,00');
    change(width, '12');
    expect(side().getByText('Не больше 9 м. Дальше край плана')).toBeTruthy();
    expect(last.plan?.levels[0].rooms?.[0].at[2]).toBe(700);
  });

  it('нажатие на угол выбранной комнаты не ищет новую и не снимает выбор', () => {
    const rooms = [{ id: 'a', name: 'Гостиная', at: [100, 100, 600, 100, 600, 500, 100, 500] }];
    render(<Host p={withPlan([light()], { levels: [sheet({ rooms })] })} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Стены' }));
    press(/^Гостиная/);
    for (const name of ['Помещение', 'Выбор']) {
      tool(name);
      press(/^Гостиная/);
      const corner = screen.getByRole('button', { name: 'Угол 3, Гостиная' });
      fireEvent.pointerDown(corner, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: at(6, 5)[0], clientY: at(6, 5)[1] });
      fireEvent.pointerUp(stage(), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: at(6, 5)[0], clientY: at(6, 5)[1] });
      expect(last.plan?.levels[0].rooms).toHaveLength(1);
      expect(side().getByRole('region', { name: 'Выбранное помещение' })).toBeTruthy();
    }
  });

  it('палец рядом с углом или розеткой ставит новое, а не выбирает соседнее', () => {
    const l = sockets();
    const rooms = [{ id: 'a', name: 'Ванная', at: [100, 100, 300, 100, 300, 300, 100, 300] }, { id: 'b', name: 'Туалет', at: [310, 100, 380, 100, 380, 300, 310, 300] }];
    const lv = sheet({ rooms, panels: [{ board: '', x: 100, y: 100 }], pts: [{ id: 'q', k: 's' as const, line: l.id, x: 500, y: 500 }] });
    render(<Host p={withPlan([l], { levels: [lv] })} />);
    const touch = (el: HTMLElement, x: number, y: number) => {
      fireEvent.pointerDown(el, { pointerId: 1, pointerType: 'touch', button: 0, clientX: x, clientY: y });
      fireEvent.pointerUp(stage(), { pointerId: 1, pointerType: 'touch', button: 0, clientX: x, clientY: y });
    };
    const [x, y] = at(5, 5);
    const mk = screen.getByRole('button', { name: /^Розетка, группа 01/ });
    tool('Розетка');
    touch(mk, x + 10, y);
    expect(last.plan?.levels[0].pts).toHaveLength(1);
    touch(mk, x + 20, y);
    expect(last.plan?.levels[0].pts).toHaveLength(2);
    fireEvent.click(screen.getByRole('radio', { name: 'Стены' }));
    tool('Выбор');
    press(/^Ванная/);
    const [cx, cy] = at(3, 3);
    touch(screen.getByRole('button', { name: 'Угол 3, Ванная' }), cx + 17, cy - 10);
    expect(side().getByRole('region', { name: 'Выбранное помещение' }).textContent).toContain('Туалет');
  });

  it('место внутри комнаты не притягивается к углу соседней', () => {
    const rooms = [{ id: 'a', name: 'Ванная', at: [100, 100, 300, 100, 300, 300, 100, 300] }, { id: 'b', name: 'Туалет', at: [305, 100, 400, 100, 400, 300, 305, 300] }];
    render(<Host p={withPlan([light()], { levels: [sheet({ rooms })] })} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Стены' }));
    tool('Помещение');
    tap(...at(6, 3.1));
    const [x, y] = [last.plan?.levels[0].rooms?.[2].at[1] ?? 0, last.plan?.levels[0].rooms?.[2].at[5] ?? 0];
    expect((x + y) / 2).toBeCloseTo(310, 5);
  });

  it('щелчок браузера после касания не добавляет угол, а клавиатура добавляет и переводит фокус', () => {
    const rooms = [{ id: 'a', name: 'Эркер', at: [100, 100, 500, 100, 600, 300, 500, 500, 100, 500] }];
    render(<Host p={withPlan([light()], { levels: [sheet({ rooms })] })} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Стены' }));
    press(/^Эркер/);
    const mid = () => screen.getByRole('button', { name: 'Добавить угол между 1 и 2' });
    const at0 = () => last.plan?.levels[0].rooms?.[0].at ?? [];
    fireEvent.click(mid(), { detail: 1 });
    expect(at0()).toHaveLength(10);
    fireEvent.click(mid());
    expect(at0()).toEqual([100, 100, 300, 100, 500, 100, 600, 300, 500, 500, 100, 500]);
    const made = screen.getByRole('button', { name: 'Угол 2, Эркер' });
    expect(document.activeElement).toBe(made);
    fireEvent.keyDown(made, { key: 'ArrowUp' });
    expect(at0()[3]).toBeLessThan(100);
    press('Удалить угол');
    expect(at0()).toHaveLength(10);
    expect(toastText()).toContain('Угол удалён');
    act(() => currentToast()?.run?.());
    expect(at0()).toHaveLength(12);
  });

  it('середину стены можно потянуть мышью: появляется угол', () => {
    const rooms = [{ id: 'a', name: 'Эркер', at: [100, 100, 500, 100, 600, 300, 500, 500, 100, 500] }];
    render(<Host p={withPlan([light()], { levels: [sheet({ rooms })] })} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Стены' }));
    press(/^Эркер/);
    const [[x, y], [tx, ty]] = [at(1, 3), at(0.5, 3.4)];
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Добавить угол между 5 и 1' }), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y });
    fireEvent.pointerMove(stage(), { pointerId: 1, pointerType: 'mouse', clientX: tx, clientY: ty });
    fireEvent.pointerUp(stage(), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: tx, clientY: ty });
    const now = last.plan?.levels[0].rooms?.[0].at ?? [];
    expect(now).toHaveLength(12);
    expect(now[10]).toBeCloseTo(50, 0);
    expect(now[11]).toBeCloseTo(340, 0);
  });

  it('обводит комнату по углам: углы по одному, шаг назад, замыкание у первого угла', () => {
    render(<Host p={withPlan([light()], { levels: [sheet()] })} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Стены' }));
    tool('По углам');
    expect(screen.getByText(/^Нажмите на первый угол/)).toBeTruthy();
    tap(...at(1, 1));
    tap(...at(5, 1));
    const box = () => within(side().getByRole('region', { name: 'Контур помещения' }));
    expect((box().getByRole('button', { name: 'Замкнуть контур' }) as HTMLButtonElement).disabled).toBe(true);
    tap(...at(9, 9));
    fireEvent.click(box().getByRole('button', { name: 'Убрать последний угол' }));
    tap(...at(7, 4));
    tap(...at(5, 7));
    tap(...at(1, 7));
    expect(box().getByText('5 углов')).toBeTruthy();
    tap(at(1, 1)[0] + 9, at(1, 1)[1] - 9);
    expect(last.plan?.levels[0].rooms?.map(r => r.at.map(Math.round))).toEqual([[100, 100, 500, 100, 700, 400, 500, 700, 100, 700]]);
    expect(side().queryByRole('region', { name: 'Контур помещения' })).toBeNull();
    expect(side().getByRole('region', { name: 'Выбранное помещение' }).textContent).toContain('30,0');
  });

  it('контур с пересечением остаётся на экране, пока его не поправят или не отменят', () => {
    render(<Host p={withPlan([light()], { levels: [sheet()] })} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Стены' }));
    tool('По углам');
    for (const [x, y] of [[1, 1], [6, 6], [6, 1], [1, 6]]) tap(...at(x, y));
    press('Замкнуть контур');
    expect(toastText()).toContain('пересекаются');
    expect(last.plan?.levels[0].rooms).toBeUndefined();
    expect(side().getByText('4 угла')).toBeTruthy();
    press('Отмена');
    expect(side().queryByRole('region', { name: 'Контур помещения' })).toBeNull();
    tap(...at(1, 1));
    tool('Помещение');
    tool('По углам');
    expect(side().queryByRole('region', { name: 'Контур помещения' })).toBeNull();
  });

  it('снимок меняется на чистый лист без потери размеров, а тесный лист не принимается', () => {
    const l = sockets();
    const lv = { ...sheet({ panels: [{ board: '', x: 100, y: 100 }], pts: [{ id: 'q', k: 's' as const, line: l.id, x: 900, y: 400 }] }), img: 'pic' };
    render(<Host p={withPlan([l], { levels: [lv] })} />);
    const len = last.lines[0].len;
    press('Заменить снимок');
    change(screen.getByLabelText('Ширина, м'), '6');
    change(screen.getByLabelText('Длина, м'), '6');
    press('Открыть чистый лист');
    expect(toastText()).toBe('План не помещается на лист. Нужен лист не меньше 8,0 × 3,0 м');
    change(screen.getByLabelText('Ширина, м'), '20');
    change(screen.getByLabelText('Длина, м'), '20');
    press('Открыть чистый лист');
    expect(last.plan?.levels[0].img).toBeUndefined();
    expect(last.plan?.levels[0].cal).toEqual([0, 0, 1000, 0, 20000]);
    expect(last.lines[0].len).toBe(len);
    act(() => currentToast()?.run?.());
    expect(last.plan?.levels[0].img).toBe('pic');
  });

  it('без комнат вместо расстановки ведёт в «Стены»', () => {
    render(<Host p={withPlan([light()], { levels: [sheet()] })} />);
    expect(screen.queryByRole('button', { name: 'Расставить точки' })).toBeNull();
    press('Открыть «Стены»');
    expect((screen.getByRole('radio', { name: 'Стены' }) as HTMLInputElement).checked).toBe(true);
  });
});

describe('план в остальных разделах', () => {
  const l = sockets();
  const drawn = { ...withPlan([{ ...l, len: 6, lenTyp: undefined, byPlan: { far: 3, br: [3, 2.5], s: 4, w: 0, l: 0, o: 0, box: true as const } }, light()], { levels: [sheet({ panels: [{ board: '', x: 100, y: 100 }], pts: [{ id: 'q', k: 's', line: l.id, x: 500, y: 400, n: 2, t: 'Чайник' }, { id: 'q2', k: 's', line: l.id, x: 700, y: 400, n: 2 }] })] }) };

  it('карточка линии говорит, что длина с плана, а у типовой длины предлагает план', () => {
    const open = vi.fn();
    const a = calcAll(drawn.lines, drawn.cfg);
    const card = (k: number) => <LineCards l={drawn.lines[k]} r={a.rows[k].r} a={a} uzoLine={false} reserve={null} lenErr={null} zones={[]} cond={null} onFloorPlan={open} dispatch={() => undefined} />;
    const { rerender } = render(card(0));
    expect(screen.getByText(/Длина с плана, кабеля с отводами 11,5/)).toBeTruthy();
    press('Открыть план');
    rerender(card(1));
    press('Посчитать по плану');
    expect(open).toHaveBeenCalledTimes(2);
  });

  it('основание длин остаётся и в проекте, который пришёл по ссылке без плана', () => {
    const { plan: _p, ...link } = drawn;
    void _p;
    const row = (p: Project) => assumptionsOf(p).find(x => x.name === 'Длины по плану')?.value;
    expect(row(drawn)).toBe('1 группа, трассы параллельно стенам: по потолку со спусками к точкам');
    expect(row(link)).toBe('1 группа, трассы параллельно стенам');
  });

  it('список групп показывает строку плана, только когда он есть', () => {
    const open = vi.fn();
    const list = (p: Project) => <GroupList p={p} a={calcAll(p.lines, p.cfg)} sel={null} onSelect={nop} onAdd={nop} onOpenProj={nop} onOpenNet={nop} onOpenOld={nop} onOpenFloorPlan={open} onExample={nop} onRooms={nop} onBlank={nop} onDelete={nop} onFix={nop} />;
    const { rerender } = render(list(drawn));
    press(/^План квартиры ?, 1.из.2 длин по плану/);
    expect(open).toHaveBeenCalled();
    rerender(list({ ...drawn, plan: undefined }));
    expect(screen.queryByRole('button', { name: /^План квартиры/ })).toBeNull();
  });

  it('печатает лист для заказчика и лист с трассами и метрами кабеля', () => {
    render(<PrintDoc p={drawn} a={calcAll(drawn.lines, drawn.cfg)} mode="plan" />);
    const doc = document.querySelector('.printdoc') as HTMLElement;
    expect(within(doc).getByText('План розеток, выключателей и светильников')).toBeTruthy();
    expect(doc.textContent).toContain('4 розетки в 2 рамках, 30 см от пола (Чайник)');
    expect(within(doc).getByText('План прокладки кабелей')).toBeTruthy();
    expect(doc.textContent).toMatch(/Г1Розетки: кухня.*6,03,0 \+\s2,511,5/);
    expect(doc.textContent).toContain('без запаса');
  });

  it('план без точек и комнат не печатает пустой лист, а без точек обходится без таблицы', () => {
    const show = (plan: SitePlan) => {
      const { unmount } = render(<PrintDoc p={{ ...drawn, plan }} a={calcAll(drawn.lines, drawn.cfg)} mode="plan" />);
      const doc = document.querySelector('.printdoc') as HTMLElement;
      const out = { text: doc.textContent ?? '', tables: doc.querySelectorAll('table').length, box: !!within(doc).queryByText('распределительная коробка') };
      unmount();
      return out;
    };
    expect(show({ levels: [sheet({})] }).text).toContain('На плане пока нет ни точек, ни комнат');
    const walls = show({ levels: [sheet({ rooms: [{ id: 'r', name: 'Кухня', at: [100, 100, 500, 100, 500, 400, 100, 400] }] })] });
    expect(walls.text).toContain('План розеток, выключателей и светильников');
    expect(walls.tables).toBe(0);
    expect(walls.box).toBe(false);
  });

  it('лист монтажника печатается и для групп, у которых длина вписана вручную', () => {
    const lines = drawn.lines.map(l => ({ ...l, byPlan: undefined, len: '9' }));
    render(<PrintDoc p={{ ...drawn, lines }} a={calcAll(lines, drawn.cfg)} mode="plan" />);
    const doc = document.querySelector('.printdoc') as HTMLElement;
    expect(within(doc).getByText('План прокладки кабелей')).toBeTruthy();
    expect(doc.textContent).toMatch(/Г1Розетки: кухня, длина вписана вручную.*9,0—9,0/);
  });
});
