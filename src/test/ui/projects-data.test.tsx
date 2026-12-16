import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { App } from '../../ui/App';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { BACKUP_AT, DAY } from '../../store/backup';
import { KEY } from '../../store/storage';
import { btn, click, dlg, toastText, wide } from './util';

vi.setConfig({ testTimeout: 60000 });

const project = (name: string, age = 0) => {
  const p = newProject({ ...sample(), sample: false }, name);
  return { ...p, created: p.created - age, updated: p.updated - age };
};
const seed = (...list: ReturnType<typeof project>[]) => localStorage.setItem(KEY, JSON.stringify({ cur: list[0].id, list }));
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 30)); });
const openProjects = () => {
  click(document.querySelector('.appbar') as HTMLElement, 'Проекты');
  return dlg('Проекты');
};
const files = (list: File[]) => ({ dataTransfer: { types: ['Files'], files: list } });

describe('projects page with data on this device', () => {
  it('has no separate exchange tab', async () => {
    seed(project('Квартира'));
    render(<App />);
    await settle();
    const d = openProjects();
    expect(d.querySelector('[role="tab"]')).toBeNull();
    expect(d.textContent).not.toContain('Обмен и данные');
  });

  it('shows how old the backup is in the summary and asks to save it when projects changed since', async () => {
    seed(project('Квартира'), project('Дом', 2 * DAY));
    localStorage.setItem(BACKUP_AT, String(Date.now() - 9 * DAY));
    render(<App />);
    await settle();
    const d = openProjects();
    const bk = d.querySelector('.pjh-kpis .pjh-bk') as HTMLElement;
    expect(bk.firstElementChild?.textContent).toBe('Резервная копия');
    expect(bk.textContent).toContain('9 дней назад');
    expect(bk.textContent).toContain('изменено 2 проекта');
    expect(bk.classList.contains('warn')).toBe(true);
    expect(btn(bk, 'Сохранить копию').className).toContain('tonal');
  });

  it('keeps a fresh backup calm', async () => {
    seed(project('Квартира', 2 * DAY));
    localStorage.setItem(BACKUP_AT, String(Date.now() - DAY));
    render(<App />);
    await settle();
    const bk = openProjects().querySelector('.pjh-bk') as HTMLElement;
    expect(bk.textContent).toContain('Вчера');
    expect(bk.textContent).toContain('изменений нет');
    expect(bk.classList.contains('warn')).toBe(false);
  });

  it('hides the backup while only the sample is here', async () => {
    render(<App />);
    await settle();
    expect(openProjects().querySelector('.pjh-bk')).toBeNull();
  });

  it('sends another project as a file from its card without opening it', async () => {
    wide(true);
    const a = project('Квартира');
    const b = project('Дача у озера');
    seed(a, b);
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    render(<App />);
    await settle();
    const d = openProjects();
    click(d, 'Дача у озера');
    const card = d.querySelector('.pjh-side') as HTMLElement;
    expect(card.getAttribute('aria-label')).toBe('Карточка объекта: Дача у озера');
    expect(card.textContent).toContain('Отправить проект');
    expect(card.textContent).toContain('ampli-дача-у-озера.json');
    click(card, 'Сохранить в файл');
    await waitFor(() => expect(toastText()).toContain('Файл сохранён'));
    const data = JSON.parse(await (create.mock.calls[0][0] as Blob).text());
    expect(data.id).toBe(b.id);
    expect(document.querySelector('.appbar')?.textContent).toContain('Квартира');
    create.mockRestore();
  });

  it('opens a project file dropped anywhere on the page', async () => {
    seed(project('Квартира'));
    render(<App />);
    await settle();
    const d = openProjects();
    const page = d.querySelector('.pjh') as HTMLElement;
    fireEvent.dragOver(page, files([]));
    expect(d.querySelector('.pjh-drop')?.textContent).toContain('Отпустите, чтобы открыть');
    const f = new File([JSON.stringify({ name: 'Из письма', lines: [], cfg: {} })], 'p.json', { type: 'application/json' });
    fireEvent.drop(page, files([f]));
    expect(d.querySelector('.pjh-drop')).toBeNull();
    await waitFor(() => expect(toastText()).toContain('Добавлено проектов: 1'));
  });

  it('ignores dragged text and refuses a dropped file larger than 32 MB', async () => {
    seed(project('Квартира'));
    render(<App />);
    await settle();
    const d = openProjects();
    const page = d.querySelector('.pjh') as HTMLElement;
    fireEvent.dragOver(page, { dataTransfer: { types: ['text/plain'], files: [] } });
    expect(d.querySelector('.pjh-drop')).toBeNull();
    const f = new File(['x'], 'big.json', { type: 'application/json' });
    Object.defineProperty(f, 'size', { value: 33 * 1024 * 1024 });
    fireEvent.drop(page, files([f]));
    await waitFor(() => expect(toastText()).toContain('Файл больше 32 МБ'));
  });

  it('opens a file and saves the backup from the file menu', async () => {
    seed(project('Квартира'));
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    render(<App />);
    await settle();
    const d = openProjects();
    const input = d.querySelector('input[type="file"]') as HTMLInputElement;
    const pick = vi.spyOn(input, 'click').mockImplementation(() => undefined);
    click(d, 'Файл и примеры');
    click(d, /\|Открыть файл/);
    expect(pick).toHaveBeenCalledTimes(1);
    click(d, 'Файл и примеры');
    click(d, /\|Сохранить резервную копию/);
    await waitFor(() => expect(toastText()).toContain('Резервная копия подготовлена'));
    expect(Number(localStorage.getItem(BACKUP_AT))).toBeGreaterThan(0);
    create.mockRestore();
  });
});
