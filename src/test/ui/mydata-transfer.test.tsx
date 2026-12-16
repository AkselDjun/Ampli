import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { App } from '../../ui/App';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { KEY } from '../../store/storage';
import { LIB_KEY, emptyLib, libReducer } from '../../store/lib';
import { libData, libFile } from '../../store/libfile';
import { seal } from '../../store/seal';
import { change, click, dlg, toastText } from './util';

vi.setConfig({ testTimeout: 60000 });

const settle = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const lib = () => JSON.parse(localStorage.getItem(LIB_KEY) as string) as { brand: { name: string; unp: string }; prices: Record<string, number>; usage: Record<string, unknown> };

const theirs = () => {
  let l = libReducer(emptyLib(), { t: 'execKind', kind: 'ip' });
  l = libReducer(l, { t: 'brand', field: 'name', value: 'Ковалёв Андрей Сергеевич' });
  l = libReducer(l, { t: 'brand', field: 'unp', value: '191234563' });
  return libReducer(l, { t: 'price', name: 'Автомат C16', value: '7' });
};

const openMove = () => {
  click(document.querySelector('.appbar') as HTMLElement, 'Проекты');
  click(dlg('Проекты'), /Открыть мои данные/i);
  const d = dlg('Мои данные');
  click(d, /\|Перенос и копия/);
  return d;
};

const pick = async (d: HTMLElement, text: string) => {
  const f = new File([text], 'm.json', { type: 'application/json' });
  fireEvent.change(d.querySelector('#mdMoveFile') as HTMLInputElement, { target: { files: [f] } });
  await settle();
};

describe('moving My data with a file', () => {
  it('saves My data to a file, encrypted when a password is set', async () => {
    localStorage.setItem(LIB_KEY, JSON.stringify(theirs()));
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    render(<App />);
    const d = openMove();
    expect(d.textContent).toContain('ИП Ковалёв Андрей Сергеевич, 1 цена');
    click(d, 'Сохранить «Мои данные»');
    await waitFor(() => expect(toastText()).toContain('Файл «Моих данных» подготовлен'), { timeout: 10000 });
    change(d.querySelector('#mdMovePass') as HTMLElement, 'секрет');
    click(d, 'Сохранить «Мои данные»');
    await waitFor(() => expect(toastText()).toContain('с паролем'), { timeout: 10000 });
    const [plain, locked] = await Promise.all(create.mock.calls.map(c => (c[0] as Blob).text()));
    expect(JSON.parse(plain)).toMatchObject({ app: 'ampli', kind: 'mydata', lib: { brand: { unp: '191234563' } } });
    expect(plain).not.toContain('usage');
    expect(JSON.parse(locked)).toMatchObject({ kind: 'sealed', of: 'mydata' });
    expect(locked).not.toContain('Ковалёв');
    create.mockRestore();
  });

  it('loads My data from a file only after a second press', async () => {
    render(<App />);
    const d = openMove();
    await pick(d, libFile(theirs()).text);
    expect(d.querySelector('.md-found')?.textContent).toContain('ИП Ковалёв Андрей Сергеевич, 1 цена');
    click(d, 'Заменить мои данные');
    expect(lib().brand.name).toBe('');
    click(d, 'Точно заменить?');
    expect(lib().brand.name).toBe('Ковалёв Андрей Сергеевич');
    expect(lib().prices['Автомат C16']).toBe(7);
    expect(toastText()).toContain('«Мои данные» загружены из файла');
    expect(d.querySelector('.md-found')).toBeNull();
  });

  it('asks for the password of a protected file', async () => {
    render(<App />);
    const d = openMove();
    await pick(d, await seal(libFile(theirs()).text, 'верный', 'mydata', 100000));
    const input = d.querySelector('#mdUnlock') as HTMLInputElement;
    change(input, 'неверный');
    click(d, 'Открыть');
    await waitFor(() => expect(d.textContent).toContain('Пароль не подходит'), { timeout: 10000 });
    expect(input.getAttribute('aria-invalid')).toBe('true');
    change(input, 'верный');
    click(d, 'Открыть');
    await waitFor(() => expect(d.querySelector('.md-found')).not.toBeNull(), { timeout: 10000 });
    expect(d.querySelector('#mdUnlock')).toBeNull();
  });

  it('explains a file without My data', async () => {
    render(<App />);
    const d = openMove();
    await pick(d, '{"app":"ampli","kind":"backup","list":[]}');
    expect(d.querySelector('[role="alert"]')?.textContent).toContain('В файле нет «Моих данных» Ampli');
    await pick(d, 'не json');
    expect(d.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('restores My data with a backup when this device has none', async () => {
    const a = newProject({ ...sample(), sample: false }, 'Квартира');
    localStorage.setItem(KEY, JSON.stringify({ cur: a.id, list: [a] }));
    render(<App />);
    await settle();
    click(document.querySelector('.appbar') as HTMLElement, 'Проекты');
    const d = dlg('Проекты');
    click(d, 'Обмен и данные');
    const f = new File([JSON.stringify({ app: 'ampli', kind: 'backup', list: [a], mydata: libData(theirs()) })], 'b.json', { type: 'application/json' });
    fireEvent.change(d.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [f] } });
    await waitFor(() => expect(lib().brand.name).toBe('Ковалёв Андрей Сергеевич'), { timeout: 10000 });
  });
});
