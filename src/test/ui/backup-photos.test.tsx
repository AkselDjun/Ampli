import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { App } from '../../ui/App';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import type { Photo, Project } from '../../core/types';
import { DAY, backupArchive } from '../../store/backup';
import { LIB_KEY, normLib } from '../../store/lib';
import { getPhoto, putPhotos } from '../../store/photos';
import { KEY } from '../../store/storage';
import { currentToast } from '../../ui/toast';
import { btn, dlg, openProjects, toastText } from './util';

vi.setConfig({ testTimeout: 60000 });

const settle = (ms = 40) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const project = (name: string, age = 0): Project => {
  const p = newProject({ ...sample(), sample: false }, name);
  return { ...p, created: p.created - age, updated: p.updated - age };
};
const photo = (id: string, line: string): Photo => ({ id, line, tag: 'before', note: '', at: 1 });
const open = async (...list: Project[]) => {
  localStorage.setItem(KEY, JSON.stringify({ cur: list[0].id, list }));
  const made = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
  render(<App />);
  await settle();
  openProjects();
  return made;
};
const saveCopy = () => fireEvent.click(btn(dlg('Проекты').querySelector('.pjh-bk') as HTMLElement, 'Сохранить копию'));

describe('резервная копия', () => {
  it('сохраняется, когда фото одного проекта осталось на другом устройстве', async () => {
    const p = project('Из аккаунта');
    const made = await open({ ...p, photos: [photo('ph-far', p.lines[0].id)] });
    saveCopy();
    await waitFor(() => expect(toastText()).not.toBe(''));
    expect(toastText()).toBe('Резервная копия подготовлена без 1 фото, которых нет на этом устройстве');
    expect(made).toHaveBeenCalled();
  });

  it('с большим числом фото открывается обратно', async () => {
    const list = ['Квартира', 'Дом', 'Дача', 'Офис'].map((name, n) => {
      const p = project(name);
      return { ...p, photos: Array.from({ length: 35 }, (_, i) => photo('ph-' + n + '-' + i, p.lines[i % p.lines.length].id)) };
    });
    const photos = list.flatMap(p => p.photos);
    const bytes = new Uint8Array(200 * 1024).fill(7);
    await putPhotos(new Map(photos.map(x => [x.id, new Blob([bytes], { type: 'image/jpeg' })])));
    const made = await open(...list);
    saveCopy();
    await waitFor(() => expect(toastText()).toBe('Резервная копия подготовлена'), { timeout: 30000 });
    const file = new File([made.mock.calls[0][0] as Blob], 'copy.json', { type: 'application/json' });
    fireEvent.drop(dlg('Проекты').querySelector('.pjh') as HTMLElement, { dataTransfer: { types: ['Files'], files: [file] } });
    await waitFor(() => expect(toastText()).not.toBe('Резервная копия подготовлена'), { timeout: 30000 });
    expect(toastText()).toBe('Все проекты из копии уже есть на этом устройстве');
  });

  it('с другого устройства не заменяет фото своего проекта, даже если номера снимков совпали', async () => {
    const shot = (n: number) => new Map([['i300', new Blob([new Uint8Array([n])], { type: 'image/jpeg' })]]);
    const far = project('С телефона');
    await putPhotos(shot(2));
    const copy = await backupArchive([{ ...far, photos: [photo('i300', far.lines[0].id)] }]);
    await putPhotos(shot(1));
    const mine = project('Свой');
    await open({ ...mine, photos: [photo('i300', mine.lines[0].id)] });
    fireEvent.drop(dlg('Проекты').querySelector('.pjh') as HTMLElement, { dataTransfer: { types: ['Files'], files: [new File([copy.text], 'copy.json')] } });
    await waitFor(() => expect(toastText()).toBe('Восстановлено проектов: 1'));
    expect(new Uint8Array(await (await getPhoto('i300') as Blob).arrayBuffer())[0]).toBe(1);
  });

  it('по еженедельному напоминанию несёт «Мои данные»', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const p = project('Квартира', 8 * DAY);
    localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
    localStorage.setItem(LIB_KEY, JSON.stringify(normLib({ prices: { 'Автомат 1P C16': 7 } })));
    const made = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    render(<App />);
    await act(async () => { vi.advanceTimersByTime(6000); });
    vi.useRealTimers();
    expect(toastText()).toBe('Резервная копия проектов не сохранялась больше недели');
    act(() => currentToast()?.run?.());
    await waitFor(() => expect(toastText()).toBe('Резервная копия подготовлена'));
    const data = JSON.parse(await (made.mock.calls[0][0] as Blob).text());
    expect(data.mydata?.prices).toEqual({ 'Автомат 1P C16': 7 });
  });
});
