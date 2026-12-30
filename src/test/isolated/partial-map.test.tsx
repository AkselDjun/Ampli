import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../core/flags', async real => ({ ...await real<object>(), PWA_ENABLED: false }));
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import { newPart } from '../../core/partdata';
import type { Part } from '../../core/partdata';
import type { PlanPoint, SitePlan } from '../../core/planpoints';
import { blankLevel } from '../../core/floorplan';
import type { Project } from '../../core/types';
import { KEY } from '../../store/storage';
import { dismissToast } from '../../ui/toast';
import { wide } from '../ui/util';
import { stored } from '../stored';

vi.setConfig({ testTimeout: 20000 });
beforeEach(() => { dismissToast(); wide(true); });

const part = (): Part => ({
  ...newPart('room'),
  rooms: [{ id: 'k', name: 'Кухня', on: true }],
  lines: [
    { id: 'a', name: 'Розетки', type: 'socket', zone: 'Кухня', sure: 'yes', act: 'swap', len: 10, apps: [{ name: 'Чайник', w: 2200, n: 1 }], cable: { metal: 'al', sec: 2.5 } },
    { id: 'b', name: 'Свет', type: 'light', zone: 'Кухня', sure: 'yes', act: 'keep', apps: [], cable: {} }
  ],
  devs: [
    { id: 'i', kind: 'in', act: 'keep', sure: 'yes', In: 40, curve: 'C', mod: 2 },
    { id: 'd', kind: 'mcb', act: 'keep', sure: 'yes', In: 16, curve: 'C', mod: 1, line: 'a' },
    { id: 'e', kind: 'mcb', act: 'keep', sure: 'yes', In: 10, curve: 'B', mod: 1, line: 'b' }
  ],
  points: [
    { id: 'q', zone: 'Кухня', k: 's', n: 2, act: 'swap', sure: 'yes', line: 'a' },
    { id: 'w', zone: 'Кухня', k: 'l', n: 1, act: 'keep', sure: 'yes', line: 'b' },
    { id: 'o', zone: 'Кухня', k: 'o', n: 1, act: 'keep', sure: 'yes' }
  ],
  tier: 'min'
});
const PTS: PlanPoint[] = [{ id: 'm1', k: 's', line: 'q', x: 200, y: 100 }, { id: 'm2', k: 's', line: 'q', x: 300, y: 100 }, { id: 'm3', k: 'l', line: 'w', x: 350, y: 350 }, { id: 'm4', k: 'o', line: 'o', x: 600, y: 300 }];
const plan = (pts: PlanPoint[]): SitePlan => ({ levels: [{ ...blankLevel('lv', 'Квартира', 10, 10), rooms: [{ id: 'r', name: 'Кухня', at: [100, 100, 600, 100, 600, 600, 100, 600] }], panels: [{ board: '', x: 120, y: 500 }], pts }] });

const saved = (): Project => {
  const s = stored();
  return s.list.find(x => x.id === s.cur) as Project;
};
const spots = () => saved().plan?.levels[0].pts.map(q => [q.line, q.x, q.y]);
const click = (el: Element) => { fireEvent.click(el); };
const open = async (own?: SitePlan) => {
  const q = newProject({ ...blank(), part: part(), ...(own ? { plan: own } : {}) }, 'Кухня', true);
  localStorage.setItem(KEY, JSON.stringify({ cur: q.id, list: [q] }));
  render(<App />);
  click(await screen.findByRole('button', { name: own ? 'Открыть план' : 'Добавить план' }, { timeout: 8000 }));
};
const map = () => screen.findByRole('dialog', { name: 'План работ' }, { timeout: 8000 });
const tab = (name: string) => click(within(screen.getByRole('navigation', { name: 'Разделы' })).getByRole('button', { name }));

describe('план частичных работ', () => {
  it('без плана сначала просит лист, остальных режимов плана нет', async () => {
    await open();
    const walls = await screen.findByRole('dialog', { name: 'План квартиры' }, { timeout: 8000 });
    expect(within(walls).queryByRole('button', { name: 'Открыть пример плана' })).toBeNull();
    fireEvent.change(within(walls).getByLabelText('Ширина, м'), { target: { value: '5' } });
    fireEvent.change(within(walls).getByLabelText('Длина, м'), { target: { value: '4' } });
    click(within(walls).getByRole('button', { name: 'Открыть чистый лист' }));
    expect(within(walls).queryByRole('radio', { name: 'Чертежи' })).toBeNull();
    expect(within(walls).queryByRole('button', { name: /Напечатать/ })).toBeNull();
    click(within(walls).getByRole('button', { name: 'Готово' }));
    const d = await map();
    click(within(d).getByRole('radio', { name: '3D' }));
    expect(within(d).getByText(/нужны масштаб и хотя бы одна/)).toBeTruthy();
  });

  it('ставит точки по списку и возвращает убранную', async () => {
    await open(plan([]));
    const d = await map();
    expect(within(d).getByText(/^Нажмите, где стоит: розетка, кухня/)).toBeTruthy();
    const put = () => click(within(d).getByRole('button', { name: 'Поставить точку в центре' }));
    put();
    put();
    expect(spots()?.map(x => x[0])).toEqual(['q', 'q']);
    click(within(d).getByRole('button', { name: /^Вывод под прибор, Кухня/ }));
    put();
    put();
    expect(spots()?.map(x => x[0])).toEqual(['q', 'q', 'o', 'w']);
    expect(within(d).getByText(/Все точки на плане/)).toBeTruthy();
    click(within(d).getByRole('button', { name: /^Светильник/ }));
    click(within(d).getByRole('button', { name: 'Убрать с плана' }));
    expect(spots()).toHaveLength(3);
    click(screen.getByRole('button', { name: 'Вернуть' }));
    expect(spots()).toHaveLength(4);
  });

  it('меняет статус и линию одной точки из двух и просит новое место', async () => {
    await open(plan(PTS));
    const d = await map();
    click(within(d).getAllByRole('button', { name: /^Розетка, замена/ })[0]);
    const own = () => within(within(d).getByRole('region', { name: 'Выбранная точка' }));
    click(own().getByRole('button', { name: '02 Свет' }));
    expect(saved().part?.points.filter(q => q.k === 's').map(q => [q.line, q.n])).toEqual([['a', 1], ['b', 1]]);
    click(own().getByRole('button', { name: /Перенос/ }));
    expect(within(d).getByText(/^Нажмите на новое место: розетка/)).toBeTruthy();
    click(within(d).getByRole('button', { name: 'Поставить точку в центре' }));
    expect(within(d).getByRole('button', { name: /перенос, новое место/ })).toBeTruthy();
    const from = within(d).getByRole('button', { name: /перенос, старое место/ });
    fireEvent.keyDown(from, { key: 'ArrowRight' });
    expect(spots()?.[0][1]).toBeGreaterThan(200);
    fireEvent.keyDown(within(d).getByRole('button', { name: /перенос, старое место/ }), { key: 'Delete' });
    expect(spots()).toHaveLength(3);
  });

  it('добавляет новую точку в работы и переставляет щиток', async () => {
    await open(plan(PTS));
    const d = await map();
    click(within(d).getByRole('button', { name: 'Новая точка' }));
    const own = within(within(d).getByRole('region', { name: 'Новая точка' }));
    click(own.getByRole('button', { name: 'Выключатель' }));
    click(within(d).getByRole('button', { name: 'Поставить точку в центре' }));
    expect(saved().part?.points[3]).toMatchObject({ k: 'w', act: 'new', zone: 'Кухня', line: 'b' });
    click(within(d).getByRole('button', { name: 'Переставить щиток' }));
    click(within(d).getByRole('button', { name: 'Поставить щиток в центре' }));
    expect(saved().plan?.levels[0].panels[0].x).not.toBe(120);
    click(screen.getByRole('button', { name: 'Вернуть' }));
    expect(saved().plan?.levels[0].panels[0].x).toBe(120);
    fireEvent.keyDown(within(d).getByRole('button', { name: 'Главный щиток' }), { key: 'Delete' });
    expect(saved().plan?.levels[0].panels).toEqual([]);
  });

  it('на шаге видно, где работаем, что отключено и что под напряжением', async () => {
    await open(plan(PTS));
    click(within(await map()).getByRole('button', { name: 'Готово' }));
    tab('Порядок');
    const steps = within(await screen.findByRole('navigation', { name: 'Порядок работ' }, { timeout: 8000 }));
    click(steps.getByRole('button', { name: /Обесточить/ }));
    const step = within(await screen.findByRole('region', { name: 'Шаг на плане' }, { timeout: 8000 }));
    expect(step.getAllByRole('button', { name: /^Розетка.*отключено/ })).toHaveLength(2);
    expect(step.getByText('Отключено')).toBeTruthy();
    click(steps.getAllByRole('button', { name: /Снять|Демонт/ })[0]);
    const next = within(await screen.findByRole('region', { name: 'Шаг на плане' }));
    await waitFor(() => expect(next.getAllByRole('button', { name: /^Розетка.*работа на этом шаге/ })).toHaveLength(2));
    click(next.getByRole('button', { name: /^Вывод под прибор/ }));
    expect(next.getByRole('status').textContent).toContain('линия неизвестна');
  });
});
