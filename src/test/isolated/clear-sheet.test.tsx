import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';

const api = vi.hoisted(() => ({ names: [] as string[], photos: 0, marks: false, own: true, clear: vi.fn(), backup: vi.fn(), folder: null as null | { name: string } }));
vi.mock('../../store/cleardevice', () => ({ notInCloud: async () => api.names, photosHere: async () => api.photos, crewUnsent: async () => api.marks, libIsFrom: () => api.own, clearDevice: api.clear }));
vi.mock('../../store/autobackup', async load => ({ ...(await load<typeof import('../../store/autobackup')>()), folderInfo: async () => api.folder }));
vi.mock('../../ui/download', async load => ({ ...(await load<typeof import('../../ui/download')>()), exportBackup: api.backup }));

import { resetCloudView, setCloudHand, setCloudView } from '../../store/cloudstate';
import { readAccount, saveAccount, saveConsent, hasConsent } from '../../ui/account';
import { ClearSheet, takeClearedNote } from '../../ui/ClearSheet';

const list = [{ ...newProject(blank(), 'Дом'), id: 'a', sample: false }];
const flush = vi.fn();
const leave = vi.fn();
const reload = vi.fn();
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 20)); });
const press = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
  await settle();
};
const open = async () => {
  const onClose = vi.fn();
  render(<ClearSheet list={list} onClose={onClose} />);
  await settle();
  return onClose;
};

beforeEach(() => {
  Object.assign(api, { names: [], photos: 0, marks: false, own: true, folder: null });
  api.clear.mockReset().mockResolvedValue(undefined);
  api.backup.mockReset().mockResolvedValue({ absent: 0, over: 0 });
  flush.mockReset().mockResolvedValue('');
  leave.mockReset().mockResolvedValue(true);
  reload.mockReset();
  vi.spyOn(window.location, 'reload').mockImplementation(reload);
  resetCloudView();
  setCloudHand({ flush, leave, ask: vi.fn() });
  saveAccount({ email: 'ivan@mail.by', name: '', phone: '' });
  saveConsent();
  sessionStorage.clear();
});

it('saves, signs out, erases and starts anew, in this order', async () => {
  await open();
  expect(screen.getByText(/1 проект останется в аккаунте ivan@mail\.by/)).toBeInTheDocument();
  expect(screen.queryByRole('checkbox')).toBeNull();
  await press('Выйти и убрать');
  const at = (f: { mock: { invocationCallOrder: number[] } }) => f.mock.invocationCallOrder[0];
  expect(at(flush)).toBeLessThan(at(leave));
  expect(at(leave)).toBeLessThan(at(api.clear));
  expect(at(api.clear)).toBeLessThan(at(reload));
  expect(api.clear).toHaveBeenCalledWith(true);
  expect(readAccount()).toBeNull();
  expect(hasConsent()).toBe(false);
  expect(takeClearedNote()).toMatch(/остались в аккаунте/);
  expect(takeClearedNote()).toBe('');
});

it.each([
  ['нет связи', () => flush.mockResolvedValue('offline'), /Нет связи/],
  ['почта не подтверждена', () => flush.mockResolvedValue('unverified'), /подтвердите почту/],
  ['отказ базы', () => flush.mockResolvedValue('denied'), /Не удалось сохранить последние правки/],
  ['сбой', () => flush.mockRejectedValue(new Error('x')), /Не удалось сохранить последние правки/],
  ['проект не ушёл', () => { api.names = ['Дом']; }, /Не сохранены в аккаунт: «Дом»/],
  ['отметки бригады не ушли', () => { api.marks = true; }, /Отметки по объектам бригады ещё не отправлены/],
  ['выход не удался', () => leave.mockResolvedValue(false), /Не удалось сохранить последние правки/],
  ['другая вкладка', () => { setCloudHand(null); setCloudView({ phase: 'other-tab' }); }, /другая вкладка Ampli/]
])('keeps everything when %s', async (_, spoil, text) => {
  spoil();
  await open();
  await press('Выйти и убрать');
  expect(screen.getByRole('alert')).toHaveTextContent(text as RegExp);
  expect(screen.getByRole('alert')).toHaveTextContent('Проекты остались на устройстве');
  expect(api.clear).not.toHaveBeenCalled();
  expect(readAccount()).not.toBeNull();
});

it('warns about photos, the folder and «Мои данные» and offers a copy', async () => {
  Object.assign(api, { photos: 3, own: false, folder: { name: 'Копии' } });
  await open();
  expect(screen.getByText(/Фото \(3\) есть только на этом устройстве/)).toBeInTheDocument();
  expect(screen.getByText(/«Копии» останутся на диске/)).toBeInTheDocument();
  await press('Сохранить резервную копию');
  expect(api.backup).toHaveBeenCalledWith(list, expect.any(Number), expect.anything());
  expect(screen.getByRole('alert')).toBeEmptyDOMElement();
  api.backup.mockResolvedValue({ absent: 0, over: 2 });
  await press('Сохранить копию ещё раз');
  expect(screen.getByRole('alert')).toHaveTextContent('без 2 фото: копия была бы больше 256 МБ. С этого устройства эти фото удалятся навсегда');
  api.backup.mockResolvedValue(false);
  await press('Сохранить копию ещё раз');
  expect(screen.getByRole('alert')).toHaveTextContent('Не удалось подготовить резервную копию');
  await press('Выйти и убрать');
  expect(api.clear).toHaveBeenCalledWith(false);
});

it('erases «Мои данные» when ticked and can repeat a failed erase without signing in', async () => {
  api.own = false;
  api.clear.mockRejectedValueOnce(new Error('x'));
  await open();
  fireEvent.click(screen.getByRole('checkbox'));
  await press('Выйти и убрать');
  expect(screen.getByRole('alert')).toHaveTextContent('убрать удалось не всё');
  expect(screen.getByRole('button', { name: 'Остаться' })).toBeDisabled();
  await press('Выйти и убрать');
  expect(flush).toHaveBeenCalledTimes(1);
  expect(api.clear).toHaveBeenLastCalledWith(true);
  expect(reload).toHaveBeenCalled();
});
