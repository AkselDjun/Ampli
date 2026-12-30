import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { readPlanPhoto } from '../../ui/planOcr';
import { btn, click, dlg, isOpen, toastText, openProjects } from '../ui/util';
import { currentToast } from '../../ui/toast';
import { stored } from '../stored';
import type { Room } from '../../core/types';
import type { PlanLevel } from '../../core/planpoints';
import type { PlanPass } from '../../core/planlabels';
import { pdfPages } from '../../ui/planPdf';
import { PlanImageError, storePlanImage } from '../../ui/floorplan/planImage';
import { column, page } from '../planpage';

vi.setConfig({ testTimeout: 60000 });

vi.mock('../../ui/planOcr', () => ({ readPlanPhoto: vi.fn() }));
vi.mock('../../ui/planPdf', async orig => ({ ...(await orig<typeof import('../../ui/planPdf')>()), pdfPages: vi.fn() }));

vi.mock('../../ui/floorplan/planImage', async orig => ({ ...(await orig<typeof import('../../ui/floorplan/planImage')>()), storePlanImage: vi.fn() }));

beforeEach(() => {
  vi.mocked(storePlanImage).mockReset().mockResolvedValue({ img: 'plan-img', ratio: 0.7 });
});

const job = (done: Promise<PlanPass[]>) => ({ done, stop: vi.fn() });
const png = () => new File(['x'], 'plan.png', { type: 'image/png' });
const names = (d: HTMLElement): string[] => Array.from(d.querySelectorAll<HTMLSelectElement>('.plan-room select')).map(x => x.value);
const about = (d: HTMLElement, i: number): string => d.querySelectorAll('.plan-room')[i].querySelector('small')?.textContent ?? '';

const openPlan = (): HTMLElement => {
  Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:plan'), revokeObjectURL: vi.fn() });
  render(<App />);
  openProjects();
  const pr = dlg('Проекты');
  click(pr, 'Новый проект');
  click(dlg('Новый проект'), 'Далее');
  return dlg('Черновик по фото или описанию');
};

const upload = (d: HTMLElement, ...f: File[]) => fireEvent.change(d.querySelector('.plan-file') as HTMLInputElement, { target: { files: f } });

const settle = () => act(async () => { await new Promise(r => setTimeout(r)); });

describe('floor plan photo', () => {
  it('waits for the network and then reads the photo by itself', async () => {
    const line = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    vi.mocked(readPlanPhoto).mockReturnValue(job(Promise.reject(new Error('net'))));
    const d = openPlan();
    upload(d, png());
    await settle();
    expect(d.textContent).toContain('Прочитаем фото, когда появится связь');
    vi.mocked(readPlanPhoto).mockReturnValue(job(Promise.resolve([column(['Гостиная 18,4', 'Кухня'])])));
    line.mockReturnValue(true);
    act(() => { window.dispatchEvent(new Event('online')); });
    await settle();
    expect(d.textContent).toContain('Нашли на фото');
    line.mockRestore();
  });
  it('fills the list of rooms from the labels on the photo and keeps edits', async () => {
    vi.mocked(readPlanPhoto).mockReturnValue(job(Promise.resolve([column(['Гостиная 18,4', 'Спальня', 'Спальня', 'Детская', 'Кухня', 'Коридор', 'Ванная', 'С/у', 'Лоджия', 'Гардеробная'])])));
    const d = openPlan();
    upload(d, png());
    await settle();
    expect(d.textContent).toContain('Нашли на фото');
    expect(d.textContent).toContain('Спальня × 2');
    expect(names(d)).toEqual(['Гостиная', 'Спальня', 'Спальня', 'Детская', 'Кухня', 'Ванная', 'Санузел', 'Гардеробная', 'Балкон', 'Коридор']);
    expect(about(d, 0)).toBe('18,4 м² · по подписи');
    click(d, /^Удалить помещение 9:/);
    click(d, 'Собрать черновик');
    click(d, 'Добавить группы');
    await settle();
    const p = stored().list.find(x => x.id === stored().cur);
    const got = p?.rooms?.map((r: Room) => r.name);
    expect(got).toEqual(expect.arrayContaining(['Гостиная', 'Спальня', 'Спальня 2', 'Детская', 'Санузел', 'Гардеробная']));
    expect(got).not.toContain('Балкон');
    expect(toastText()).toContain('Группы собраны: ');
  });

  it('keeps the photos as floors of the plan and opens it from the toast', async () => {
    vi.mocked(readPlanPhoto).mockImplementation(() => job(Promise.resolve([column(['Кухня', 'Спальня', 'Ванная'])])));
    vi.mocked(storePlanImage).mockResolvedValueOnce({ img: 'one', ratio: 0.7 }).mockResolvedValueOnce({ img: 'two', ratio: 0.8 });
    const d = openPlan();
    upload(d, png(), png());
    await settle();
    await settle();
    click(d, 'Собрать черновик');
    expect((within(d).getByRole('checkbox', { name: /^Сохранить снимки как план квартиры/ }) as HTMLInputElement).checked).toBe(true);
    click(d, 'Добавить группы');
    await settle();
    const p = stored().list.find(x => x.id === stored().cur);
    expect(p?.plan?.levels.map((l: PlanLevel) => [l.name, l.img, l.ratio])).toEqual([['Этаж 1', 'one', 0.7], ['Этаж 2', 'two', 0.8]]);
    act(() => currentToast()?.run?.());
    expect(isOpen('План квартиры')).toBe(true);
    click(dlg('План квартиры'), 'Готово');
    expect(isOpen('План квартиры')).toBe(false);
  });

  it('adds the groups without a plan when the box is cleared or the photo cannot be saved', async () => {
    vi.mocked(readPlanPhoto).mockImplementation(() => job(Promise.resolve([column(['Кухня', 'Спальня', 'Ванная'])])));
    vi.mocked(storePlanImage).mockRejectedValue(new PlanImageError('store'));
    const d = openPlan();
    upload(d, png());
    await settle();
    click(d, 'Собрать черновик');
    fireEvent.click(within(d).getByRole('checkbox', { name: /^Сохранить снимок как план квартиры/ }));
    expect(storePlanImage).not.toHaveBeenCalled();
    fireEvent.click(within(d).getByRole('checkbox', { name: /^Сохранить снимок как план квартиры/ }));
    click(d, 'Добавить группы');
    await settle();
    const p = stored().list.find(x => x.id === stored().cur);
    expect(p?.plan).toBeUndefined();
    expect(p?.lines.length).toBeGreaterThan(0);
    expect(isOpen('Черновик по фото или описанию')).toBe(false);
  });

  it('suggests rooms by area when the plan has no names', async () => {
    vi.mocked(readPlanPhoto).mockReturnValue(job(Promise.resolve([page([['17,4', 100, 100], ['12,1', 500, 100], ['8,3', 800, 100], ['7,6', 100, 500], ['2,6', 500, 500], ['1,1', 800, 500]])])));
    const d = openPlan();
    upload(d, png());
    await settle();
    expect(d.textContent).toContain('6 помещений без названия, только с площадью');
    expect(d.textContent).toContain('назначение помещения угадано по площади');
    expect(names(d)).toEqual(['Гостиная', 'Спальня', 'Кухня', 'Ванная', 'Туалет', 'Коридор']);
    fireEvent.change(within(d).getByLabelText('Помещение 2'), { target: { value: 'Кухня' } });
    expect(about(d, 1)).toBe('12,1 м²');
    expect(about(d, 2)).toBe('8,3 м² · угадано по площади');
  });

  it('adds up the floors from several photos and pages of a PDF', async () => {
    vi.mocked(readPlanPhoto)
      .mockReturnValueOnce(job(Promise.resolve([column(['Кухня', 'Гостиная', 'Санузел', 'Коридор'])])))
      .mockReturnValueOnce(job(Promise.resolve([column(['Спальня', 'Спальня', 'Ванная', 'Коридор'])])));
    vi.mocked(pdfPages).mockResolvedValueOnce({ pages: [png(), png()], total: 2 });
    const d = openPlan();
    upload(d, new File(['x'], 'house.pdf', { type: 'application/pdf' }));
    await settle();
    await settle();
    expect(d.querySelectorAll('.plan-pic')).toHaveLength(2);
    expect(names(d)).toEqual(['Гостиная', 'Кухня', 'Санузел', 'Коридор', 'Спальня', 'Спальня', 'Ванная', 'Коридор']);
    expect(btn(d, 'Добавить ещё снимок')).toBeTruthy();
  });

  it('says when a PDF does not open and when there are too many photos', async () => {
    vi.mocked(pdfPages).mockRejectedValueOnce(new Error('password'));
    const d = openPlan();
    upload(d, new File(['x'], 'house.pdf', { type: '' }));
    await settle();
    expect(toastText()).toContain('Не получилось открыть PDF');
    vi.mocked(readPlanPhoto).mockReturnValue({ done: new Promise(() => undefined), stop: vi.fn() });
    upload(d, png(), png(), png(), png(), png());
    await settle();
    expect(d.querySelectorAll('.plan-pic')).toHaveLength(4);
    expect(d.textContent).toContain('Ждёт очереди');
    expect(toastText()).toContain('Помещается до 4 снимков');
  });

  it('keeps the manual way when the photo has no labels or cannot be read', async () => {
    vi.mocked(readPlanPhoto).mockReturnValueOnce(job(Promise.resolve([column(['Масштаб 1:100'])])));
    const d = openPlan();
    upload(d, png());
    await settle();
    expect(d.textContent).toContain('Названий и площадей на фото не нашли');
    expect(names(d)).toEqual(['Комната', 'Кухня', 'Ванная', 'Коридор']);
    vi.mocked(readPlanPhoto).mockReturnValueOnce(job(Promise.reject(new Error('no wasm'))));
    click(d, 'Заменить');
    upload(d, png());
    await settle();
    expect(d.querySelectorAll('.plan-pic')).toHaveLength(1);
    expect(d.textContent).toContain('Не получилось прочитать фото');
    vi.mocked(readPlanPhoto).mockReturnValueOnce(job(Promise.resolve([column(['Кухня', 'Комната', 'Комната'])])));
    click(d, 'Прочитать ещё раз');
    await settle();
    expect(names(d)).toEqual(['Комната', 'Комната', 'Кухня', 'Ванная', 'Коридор']);
    expect(about(d, 3)).toBe('на планировке не найдено');
  });

  it('stops reading when the photo is removed and refuses other files', async () => {
    const stop = vi.fn();
    vi.mocked(readPlanPhoto).mockReturnValue({ done: new Promise(() => undefined), stop });
    const d = openPlan();
    upload(d, new File(['x'], 'plan.txt', { type: 'text/plain' }));
    expect(toastText()).toContain('Этот файл не открывается');
    upload(d, png());
    await settle();
    expect(d.querySelector('.plan-pic img')?.getAttribute('src')).toBe('blob:plan');
    expect(d.textContent).toContain('Читаем подписи и площади');
    click(d, /^Удалить снимок/);
    expect(stop).toHaveBeenCalled();
    expect(d.querySelector('.plan-pic')).toBeNull();
    expect(btn(d, 'Собрать черновик')).toBeTruthy();
    act(() => currentToast()?.run?.());
    await settle();
    expect(d.querySelector('.plan-pic')).toBeTruthy();
  });
});
