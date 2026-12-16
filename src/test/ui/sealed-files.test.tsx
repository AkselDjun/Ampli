import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { App } from '../../ui/App';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { KEY } from '../../store/storage';
import { sealFile } from '../sealed';
import { storedProjects } from '../stored';
import { click, dlg, toastText, wide } from './util';

vi.setConfig({ testTimeout: 60000 });

const project = (name: string) => ({ ...newProject({ ...sample(), sample: false }, name), client: 'Петров П. П.', address: 'Гродно, ул. Советская, 5' });
const seed = (...list: ReturnType<typeof project>[]) => localStorage.setItem(KEY, JSON.stringify({ cur: list[0].id, list }));
const settle = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const openShare = () => {
  click(document.querySelector('.appbar') as HTMLElement, 'Проекты');
  return dlg('Проекты');
};
const ask = () => dlg('Открыть файл');
const importFile = async (d: HTMLElement, text: string) => {
  const f = new File([text], 'b.json', { type: 'application/json' });
  fireEvent.change(d.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [f] } });
  await settle();
};
const type = (el: HTMLInputElement, v: string) => fireEvent.change(el, { target: { value: v } });

describe('old files protected with a password', () => {
  it('saves the backup and the project file open, without a password field', async () => {
    seed(project('Квартира'));
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    wide(true);
    render(<App />);
    await settle();
    const d = openShare();
    expect(document.querySelector('input[type="password"]')).toBeNull();
    click(d, 'Сохранить копию');
    await waitFor(() => expect(toastText()).toContain('Резервная копия подготовлена'), { timeout: 10000 });
    click(d, 'Сохранить в файл');
    await waitFor(() => expect(toastText()).toContain('Файл сохранён'), { timeout: 10000 });
    for (const call of create.mock.calls) {
      const text = await (call[0] as Blob).text();
      expect((JSON.parse(text) as { kind?: string }).kind).not.toBe('sealed');
      expect(text).toContain('Петров');
    }
    expect(create).toHaveBeenCalledTimes(2);
    create.mockRestore();
  });

  it('asks for the password when opening a protected backup', async () => {
    const a = project('Квартира');
    const b = project('Дача');
    seed(a);
    render(<App />);
    await settle();
    const d = openShare();
    const file = await sealFile(JSON.stringify({ app: 'ampli', kind: 'backup', list: [a, b] }), 'верный', 'backup', 100000);
    await importFile(d, file);
    const input = document.querySelector('#unlockPass') as HTMLInputElement;
    expect(input).toBeTruthy();
    type(input, 'неверный');
    click(ask(), 'Открыть');
    await waitFor(() => expect(ask().textContent).toContain('Пароль не подходит'), { timeout: 10000 });
    expect(input.getAttribute('aria-invalid')).toBe('true');
    type(input, 'верный');
    click(ask(), 'Открыть');
    await waitFor(() => expect(toastText()).toContain('Восстановлено проектов: 1'), { timeout: 10000 });
    expect(document.querySelector('#unlockPass')).toBeNull();
    await settle();
    expect((await storedProjects()).map(x => x.id)).toContain(b.id);
  });

  it('closes the password prompt on cancel without importing', async () => {
    const a = project('Квартира');
    seed(a);
    render(<App />);
    await settle();
    const d = openShare();
    await importFile(d, await sealFile(JSON.stringify(project('Дача')), 'p', 'project', 100000));
    click(ask(), 'Отмена');
    expect(document.querySelector('#unlockPass')).toBeNull();
    expect((await storedProjects()).length).toBe(1);
  });

  it('reports a damaged protected file', async () => {
    seed(project('Квартира'));
    render(<App />);
    await settle();
    const d = openShare();
    const o = JSON.parse(await sealFile('x', 'p', 'project', 100000)) as Record<string, unknown>;
    await importFile(d, JSON.stringify({ ...o, v: 9 }));
    type(document.querySelector('#unlockPass') as HTMLInputElement, 'p');
    click(ask(), 'Открыть');
    await waitFor(() => expect(toastText()).toContain('Файл повреждён'), { timeout: 10000 });
  });
});
