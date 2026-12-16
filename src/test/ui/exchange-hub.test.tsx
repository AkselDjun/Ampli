import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { App } from '../../ui/App';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { BACKUP_AT, DAY } from '../../store/backup';
import { KEY } from '../../store/storage';
import { click, dlg, toastText } from './util';

vi.setConfig({ testTimeout: 60000 });

const project = (name: string, age = 0) => {
  const p = newProject({ ...sample(), sample: false }, name);
  return { ...p, created: p.created - age, updated: p.updated - age };
};
const seed = (...list: ReturnType<typeof project>[]) => localStorage.setItem(KEY, JSON.stringify({ cur: list[0].id, list }));
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 30)); });
const openShare = () => {
  click(document.querySelector('.appbar') as HTMLElement, 'Проекты');
  const d = dlg('Проекты');
  click(d, 'Обмен и данные');
  return d;
};
const kpi = (d: HTMLElement, label: string) => Array.from(d.querySelectorAll<HTMLElement>('.xh-kpi')).find(x => x.firstElementChild?.textContent === label) as HTMLElement;

describe('exchange dashboard', () => {
  it('shows how old the backup is and asks to save it when projects changed since', async () => {
    seed(project('Квартира'), project('Дом', 2 * DAY));
    localStorage.setItem(BACKUP_AT, String(Date.now() - 9 * DAY));
    render(<App />);
    await settle();
    const d = openShare();
    const bk = kpi(d, 'Резервная копия');
    expect(bk.textContent).toContain('9 дней назад');
    expect(bk.textContent).toContain('после неё изменено 2 проекта');
    expect(bk.classList.contains('warn')).toBe(true);
    expect(d.querySelector('.xh-bk')?.textContent).toContain('Пора сохранить');
    expect(kpi(d, 'Проекты').textContent).toContain('2');
    expect(kpi(d, 'Пароль для ссылок и файлов').textContent).toContain('Не задан');
    fireEvent.change(d.querySelector('#filePass') as HTMLInputElement, { target: { value: 'тайна' } });
    expect(kpi(d, 'Пароль для ссылок и файлов').textContent).toContain('Задан');
  });

  it('sends another project as a file without opening it', async () => {
    const a = project('Квартира');
    const b = project('Дача у озера');
    seed(a, b);
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    render(<App />);
    await settle();
    const d = openShare();
    const sel = d.querySelector('select[aria-label="Проект для отправки"]') as HTMLSelectElement;
    expect(Array.from(sel.options).map(o => o.textContent)).toEqual(['Квартира (открыт)', 'Дача у озера']);
    fireEvent.change(sel, { target: { value: b.id } });
    expect(d.querySelector('.xh-pick-t')?.textContent).toContain('Дача у озера');
    expect(d.textContent).toContain('ampli-дача-у-озера.json');
    click(d, 'Сохранить в файл');
    await waitFor(() => expect(toastText()).toContain('Файл сохранён'));
    const data = JSON.parse(await (create.mock.calls[0][0] as Blob).text());
    expect(data.id).toBe(b.id);
    expect(document.querySelector('.appbar')?.textContent).toContain('Квартира');
    create.mockRestore();
  });

  it('opens a project file dropped on the drop zone', async () => {
    seed(project('Квартира'));
    render(<App />);
    await settle();
    const d = openShare();
    const zone = d.querySelector('.xh-drop') as HTMLElement;
    fireEvent.dragOver(zone, { dataTransfer: { files: [] } });
    expect(zone.classList.contains('on')).toBe(true);
    const f = new File([JSON.stringify({ name: 'Из письма', lines: [], cfg: {} })], 'p.json', { type: 'application/json' });
    fireEvent.drop(zone, { dataTransfer: { files: [f] } });
    expect(zone.classList.contains('on')).toBe(false);
    await waitFor(() => expect(toastText()).toContain('Добавлено проектов: 1'));
  });

  it('refuses a dropped file larger than 32 MB', async () => {
    seed(project('Квартира'));
    render(<App />);
    await settle();
    const d = openShare();
    const f = new File(['x'], 'big.json', { type: 'application/json' });
    Object.defineProperty(f, 'size', { value: 33 * 1024 * 1024 });
    fireEvent.drop(d.querySelector('.xh-drop') as HTMLElement, { dataTransfer: { files: [f] } });
    await waitFor(() => expect(toastText()).toContain('Файл больше 32 МБ'));
  });
});
