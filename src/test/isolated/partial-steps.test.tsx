import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../core/flags', async real => ({ ...await real<object>(), PWA_ENABLED: false }));
vi.mock('../../ui/photoScale', () => ({ PHOTO_MAX_SIDE: 1280, scalePhoto: async () => new Blob(['x'], { type: 'image/jpeg' }) }));
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { PrintDoc } from '../../ui/PrintDoc';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import { newPart } from '../../core/partdata';
import type { Part, PartDev, PartLine } from '../../core/partdata';
import { markStep, partSteps } from '../../core/partsteps';
import type { Photo, Project } from '../../core/types';
import { KEY } from '../../store/storage';
import { dismissToast } from '../../ui/toast';
import { wide } from '../ui/util';
import { stored } from '../stored';

vi.setConfig({ testTimeout: 20000 });
beforeEach(() => { dismissToast(); wide(true); });

const line = (o: Partial<PartLine> = {}): PartLine => ({ id: 'a', name: 'Розетки', type: 'socket', zone: 'Кухня', sure: 'yes', act: 'swap', len: 10, apps: [{ name: 'Чайник', w: 2200, n: 1 }], cable: { metal: 'al', sec: 2.5 }, ...o });
const dev = (o: Partial<PartDev> = {}): PartDev => ({ id: 'd', kind: 'mcb', act: 'keep', sure: 'yes', In: 16, curve: 'C', mod: 1, line: 'a', ...o });
const IN = dev({ id: 'i', kind: 'in', In: 40, mod: 2, line: undefined });
const part = (o: Partial<Part> = {}): Part => ({ ...newPart('room'), rooms: [{ id: 'k', name: 'Кухня', on: true }], lines: [line()], devs: [IN, dev()], points: [{ id: 'q', zone: 'Кухня', k: 's', n: 3, act: 'swap', sure: 'yes', line: 'a' }], tier: 'min', ...o });
const project = (p: Part, photos: Photo[] = []): Project => newProject({ ...blank(), part: p, photos }, 'Кухня', true);
const all = (p: Part): Part => partSteps(p).reduce((q, s) => markStep(q, s.id, true), p);

const saved = (): Part => {
  const s = stored();
  return (s.list.find(x => x.id === s.cur) as Project).part as Part;
};
const open = async (p: Part, tab = 'Порядок') => {
  const q = project(p);
  localStorage.setItem(KEY, JSON.stringify({ cur: q.id, list: [q] }));
  render(<App />);
  await waitFor(() => { if (!document.querySelector('main.pw')) throw new Error('wait'); }, { timeout: 5000 });
  click(within(screen.getByRole('navigation', { name: 'Разделы' })).getByRole('button', { name: tab }));
  await waitFor(() => { if (document.querySelector('.pw-wait')) throw new Error('wait'); }, { timeout: 5000 });
};
const click = (el: Element) => { fireEvent.click(el); };
const main = () => within(screen.getByRole('group', { name: 'Главное действие' })).getByRole('button');
const steps = () => screen.getByRole('navigation', { name: 'Порядок работ' });
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('порядок работ', () => {
  it('без отмеченных работ предлагает их отметить, свою задачу добавляет и удаляет', async () => {
    await open(part({ rooms: [], lines: [], devs: [], points: [] }));
    expect(screen.getByRole('button', { name: 'Отметить работы' })).toBeTruthy();
    type('Новая задача', 'Купить крышку');
    click(screen.getByRole('button', { name: 'Добавить' }));
    expect(within(steps()).getByText('Купить крышку')).toBeTruthy();
    click(screen.getByRole('button', { name: 'Удалить: Купить крышку' }));
    expect(screen.queryByRole('navigation', { name: 'Порядок работ' })).toBeNull();
    click(screen.getByRole('button', { name: 'Отметить работы' }));
    expect(document.querySelector('main.pw')?.getAttribute('data-tab')).toBe('work');
  });

  it('шаг отмечается, снимается, а работа без отключения предупреждает', async () => {
    await open(part());
    expect(main().textContent).toBe('Снимки сделаны');
    click(main());
    expect(screen.getByRole('heading', { name: 'Обесточить линии' })).toBeTruthy();
    expect(screen.getByText('Отключено: Розетки')).toBeTruthy();
    click(within(steps()).getByRole('button', { name: /Демонтаж: Кухня/ }));
    expect(screen.getByText('Сначала отключите напряжение.')).toBeTruthy();
    click(screen.getByRole('button', { name: 'К шагу «Обесточить линии»' }));
    click(main());
    expect(saved().done).toHaveProperty('cut');
    expect(screen.queryByText('Сначала отключите напряжение.')).toBeNull();
    click(within(steps()).getByRole('button', { name: /Обесточить линии/ }));
    expect(main().textContent).toBe('К текущему шагу');
    click(screen.getByRole('button', { name: 'Снять отметку' }));
    expect(saved().done).not.toHaveProperty('cut');
  });

  it('фото шага сохраняется с меткой «до» и удаляется с возвратом', async () => {
    await open(part());
    const input = screen.getByTestId('ps-part:кухня');
    fireEvent.change(input, { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] } });
    const del = await screen.findByRole('button', { name: 'Удалить фото 1: Кухня' });
    await waitFor(() => {
      const s = stored();
      expect(s.list.find(x => x.id === s.cur)?.photos).toMatchObject([{ tag: 'before', line: 'part:кухня' }]);
    });
    click(del);
    expect(screen.queryByRole('button', { name: 'Удалить фото 1: Кухня' })).toBeNull();
    click(await screen.findByRole('button', { name: 'Вернуть' }));
    expect(await screen.findByRole('button', { name: 'Удалить фото 1: Кухня' })).toBeTruthy();
  });

  it('замеры проверяются сразу: плохая изоляция и медленное УЗО', async () => {
    await open(part());
    click(within(steps()).getByRole('button', { name: /Измерить линии/ }));
    type('Изоляция, МОм', '0,3');
    expect(screen.getByText('Изоляция меньше 0,5 МОм')).toBeTruthy();
    type('Изоляция, МОм', '200');
    type('Петля, Ом', '0,6');
    expect(screen.getByText('Соответствует')).toBeTruthy();
    type('УЗО отключилось за, мс', '400');
    expect(screen.getByText('УЗО отключилось позже 300 мс')).toBeTruthy();
    expect(saved().lines[0].meas).toEqual({ ins: 200, zs: 0.6, ms: 400 });
  });

  it('неисправность: признак меняет порядок поиска, записи сохраняются', async () => {
    await open(part({ scen: 'fault', lines: [], devs: [], points: [], tier: undefined }));
    click(within(steps()).getByRole('button', { name: /Найти неисправность/ }));
    click(screen.getByRole('button', { name: 'Отключается УЗО' }));
    type('Что нашли', 'Пробит ТЭН');
    type('Что сделали', 'Отключили водонагреватель');
    expect(saved().fault).toEqual({ sym: 'rcd', found: 'Пробит ТЭН', fix: 'Отключили водонагреватель' });
    expect(main().textContent).toBe('Неисправность найдена');
  });

  it('когда все шаги отмечены, ведёт в отчёт', async () => {
    await open(all(part()));
    expect(screen.getByText('Все шаги отмечены.')).toBeTruthy();
    click(main());
    expect(await screen.findByRole('region', { name: 'Что сделано' })).toBeTruthy();
  });
});

describe('сравнение щитка', () => {
  it('ползунок, список изменений и фильтр', async () => {
    await open(part({ devs: [IN, dev({ In: 25 })] }), 'Щиток');
    click(screen.getByRole('radio', { name: 'Сравнить' }));
    const edge = screen.getByRole('slider');
    expect(edge.getAttribute('aria-valuetext')).toBe('Слева было, справа станет');
    fireEvent.change(edge, { target: { value: '0' } });
    expect(edge.getAttribute('aria-valuetext')).toBe('Видно, что станет');
    expect(screen.getByRole('list', { name: 'Изменения в щитке' }).textContent).toMatch(/Автомат C25, линия 01 Розетки\. Станет: /);
    const count = () => document.querySelectorAll('[data-side=was] .pw-slot').length;
    const before = count();
    click(screen.getByRole('checkbox', { name: 'Только изменения' }));
    expect(count()).toBeLessThan(before);
  });

  it('без изменений и без аппаратов говорит об этом', async () => {
    await open(part({ lines: [line({ act: 'keep' })], points: [] }), 'Щиток');
    click(screen.getByRole('radio', { name: 'Сравнить' }));
    expect(screen.getByText('Щиток не меняется.')).toBeTruthy();
  });
});

describe('отчёт', () => {
  it('на экране: незаконченное, своя рекомендация и смета по желанию', async () => {
    await open(part(), 'Отчёт');
    expect(screen.getByText(/Работы не закончены/)).toBeTruthy();
    expect(screen.getByText('Выполненных работ пока нет.')).toBeTruthy();
    type('Своя рекомендация', 'Проверить через год');
    click(screen.getByRole('button', { name: 'Добавить' }));
    click(screen.getByRole('checkbox', { name: 'Добавить смету' }));
    expect(saved()).toMatchObject({ sum: true, adv: [{ text: 'Проверить через год' }] });
    click(screen.getByRole('button', { name: 'К порядку работ' }));
    expect(await screen.findByRole('navigation', { name: 'Порядок работ' })).toBeTruthy();
  });

  const doc = (p: Part, photos: Photo[] = []) => {
    const q = project(p, photos);
    return render(<PrintDoc p={{ ...q, market: { ref: true }, extras: [{ id: 'e', name: 'Вынос мусора', qty: 1, unit: 'раз', price: 50 }] }} a={calcAll([], q.cfg)} mode="part" />).container.textContent.replace(/[\u00a0\u202f]/g, ' ');
  };

  it('документ: замеры, фото и смета только по отметке', () => {
    const p = all(part({ lines: [line({ meas: { ins: 200, zs: 0.6, ms: 30 } })], fault: { sym: 'heat', fix: 'Заменили зажим' } }));
    const photos: Photo[] = [{ id: 'p1', tag: 'before', line: 'part@panel', note: '', at: 1 }, { id: 'p2', tag: 'after', line: 'part:кухня', note: '', at: 1 }];
    const t = doc(p, photos);
    expect(t).toContain('Работы закончены');
    expect(t).toContain('Что нашли: не записано');
    expect(t).toContain('Заменили зажим');
    expect(t).toContain('До: Щиток');
    expect(t).toContain('После: Кухня');
    expect(t).not.toContain('Итого');
    const sum = doc({ ...p, sum: true });
    expect(sum).toContain('Итого');
    expect(sum).toContain('Вынос мусора');
  });

  it('документ до работ не выдаёт план за сделанное', () => {
    const t = doc(part());
    expect(t).toContain('Выполненных работ пока нет.');
    expect(t).toContain('Осталось сделать');
  });
});
