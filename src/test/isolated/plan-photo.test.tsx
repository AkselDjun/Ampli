import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { readPlanPhoto } from '../../ui/planOcr';
import { btn, click, dlg, toastText } from '../ui/util';
import { stored } from '../stored';
import type { Room } from '../../core/types';

vi.setConfig({ testTimeout: 60000 });

vi.mock('../../ui/planOcr', () => ({ readPlanPhoto: vi.fn() }));

const job = (done: Promise<string[]>) => ({ done, stop: vi.fn() });
const png = () => new File(['x'], 'plan.png', { type: 'image/png' });
const count = (d: HTMLElement, l: string): string => (within(d).getByLabelText(l + ', количество') as HTMLInputElement).value;

const openPlan = (): HTMLElement => {
  Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:plan'), revokeObjectURL: vi.fn() });
  render(<App />);
  click(document.querySelector('.appbar') as HTMLElement, 'Проекты');
  const pr = dlg('Проекты');
  click(pr, '+ Новый проект');
  click(pr, /Пустой проект/);
  click(pr, 'Загрузить планировку');
  return dlg('Черновик по планировке');
};

const upload = (d: HTMLElement, f: File) => fireEvent.change(d.querySelector('.plan-file') as HTMLInputElement, { target: { files: [f] } });

describe('floor plan photo', () => {
  it('fills rooms from the labels on the photo and names living rooms as labelled', async () => {
    vi.mocked(readPlanPhoto).mockReturnValue(job(Promise.resolve(['Гостиная\nСпальня\nСпальня\nДетская\nКухня\nКоридор', 'Ванная С/у\nЛоджия'])));
    const d = openPlan();
    upload(d, png());
    await act(async () => {});
    expect(d.textContent).toContain('Нашли на фото');
    expect(d.textContent).toContain('Спальня × 2');
    expect(count(d, 'Жилые комнаты')).toBe('4');
    expect(count(d, 'Туалет')).toBe('1');
    expect(count(d, 'Балкон, лоджия')).toBe('1');
    expect(d.textContent).toContain('по фото');
    click(d, 'Меньше: Балкон, лоджия');
    expect(count(d, 'Балкон, лоджия')).toBe('0');
    click(d, 'Собрать черновик');
    click(d, 'Добавить группы');
    const p = stored().list.find(x => x.id === stored().cur);
    expect(p?.rooms?.map((r: Room) => r.name)).toEqual(expect.arrayContaining(['Гостиная', 'Спальня', 'Спальня 2', 'Детская', 'Туалет']));
    expect(p?.rooms?.map((r: Room) => r.name)).not.toContain('Балкон');
    expect(toastText()).toContain('Группы собраны по планировке');
  });

  it('keeps the manual way when the photo has no room labels or cannot be read', async () => {
    vi.mocked(readPlanPhoto).mockReturnValueOnce(job(Promise.resolve(['12,4 м²'])));
    const d = openPlan();
    upload(d, png());
    await act(async () => {});
    expect(d.textContent).toContain('Подписей помещений на фото не нашли');
    expect(count(d, 'Жилые комнаты')).toBe('1');
    vi.mocked(readPlanPhoto).mockReturnValueOnce(job(Promise.reject(new Error('no wasm'))));
    click(d, 'Заменить');
    upload(d, png());
    await act(async () => {});
    expect(d.textContent).toContain('Не получилось прочитать фото');
    vi.mocked(readPlanPhoto).mockReturnValueOnce(job(Promise.resolve(['Кухня\nКомната\nКомната'])));
    click(d, 'Прочитать ещё раз');
    await act(async () => {});
    expect(count(d, 'Жилые комнаты')).toBe('2');
  });

  it('stops reading when the photo is removed and refuses files that are not images', () => {
    const stop = vi.fn();
    vi.mocked(readPlanPhoto).mockReturnValue({ done: new Promise(() => undefined), stop });
    const d = openPlan();
    upload(d, new File(['x'], 'plan.txt', { type: 'text/plain' }));
    expect(toastText()).toContain('Это не изображение');
    upload(d, png());
    expect(d.querySelector('.plan-pic img')?.getAttribute('src')).toBe('blob:plan');
    expect(d.textContent).toContain('Читаем подписи помещений');
    click(d, 'Убрать');
    expect(stop).toHaveBeenCalled();
    expect(d.querySelector('.plan-pic')).toBeNull();
    expect(btn(d, 'Собрать черновик')).toBeTruthy();
  });
});
