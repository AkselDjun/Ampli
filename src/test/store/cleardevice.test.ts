import { expect, it } from 'vitest';
import { freshCloud } from '../../core/cloudtypes';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import type { Photo, Project } from '../../core/types';
import { ASK_DRAFTS_KEY, askDraft, saveAskDraft } from '../../store/askdrafts';
import { autoBackup, autoCopies, lastAuto } from '../../store/autobackup';
import { clearDevice, libIsFrom, notInCloud, photosHere } from '../../store/cleardevice';
import { readCloud, saveCloud } from '../../store/cloudstate';
import { emptyLib, saveLib } from '../../store/lib';
import { photoKeys, putPhoto } from '../../store/photos';
import { getShelf, putShelf } from '../../store/shelf';
import { CLEARED_KEY, REVISION_KEY, isFirstRun, readProjects, saveBoot, writeProjects, writeProjectsChecked } from '../../store/storage';

const photo = (id: string): Photo => ({ id, tag: 'before', line: 'x', note: '', at: 1 });
const make = (id: string, updated: number, photos: string[] = []): Project => ({ ...newProject(blank(), id), id, updated, sample: false, photos: photos.map(photo) });
const jpeg = () => new Blob([new Uint8Array([1])], { type: 'image/jpeg' });
const seed = async () => {
  const mine = make('a', 5, ['mine', 'gone']);
  await writeProjects([mine], []);
  saveBoot(mine, ['a']);
  await putPhoto('mine', jpeg());
  await putPhoto('theirs', jpeg());
  await putShelf('u2', { state: null, list: [make('c', 1, ['theirs'])] });
  saveCloud({ ...freshCloud('u1'), base: { a: 5 } });
  localStorage.setItem('ampli-premigrate-3', 'Дом');
  localStorage.setItem('ampli-team', 'anna');
  saveLib({ ...emptyLib(), prices: { x: 1 } });
  return mine;
};

it('names the projects whose last change is not in the account, also those saved by another tab', async () => {
  const mine = await seed();
  expect(await notInCloud([mine])).toEqual([]);
  expect(await notInCloud([{ ...mine, updated: 6 }])).toEqual(['a']);
  expect(await notInCloud([mine, { ...make('s', 1), sample: true }])).toEqual([]);
  await writeProjects([make('b', 1)], []);
  expect(await notInCloud([mine])).toEqual(['b']);
  expect(await photosHere([mine])).toBe(1);
});

it('erases own projects, photos and copies and keeps what belongs to another account', async () => {
  const mine = await seed();
  await autoBackup([make('a', 5)], 1000, true);
  expect(await autoCopies()).toHaveLength(1);
  saveAskDraft({ id: 'z', at: 1, who: 'Ольга', note: '', rows: {} });
  expect(askDraft('z')?.who).toBe('Ольга');
  const was = localStorage.getItem(REVISION_KEY);
  await clearDevice(false);
  expect(await readProjects()).toEqual([]);
  expect(await photoKeys()).toEqual(['theirs']);
  expect((await getShelf('u2'))?.list.map(p => p.id)).toEqual(['c']);
  expect(await autoCopies()).toEqual([]);
  expect(lastAuto()).toBe(0);
  expect(readCloud()).toBeNull();
  for (const k of ['ampli-boot', 'ampli-premigrate-3', 'ampli-team', ASK_DRAFTS_KEY]) expect(localStorage.getItem(k)).toBeNull();
  expect(localStorage.getItem('ampli-lib-v1')).not.toBeNull();
  expect(localStorage.getItem(CLEARED_KEY)).not.toBeNull();
  const now = localStorage.getItem(REVISION_KEY);
  expect(now).not.toBe(was);
  await writeProjectsChecked([mine], [], now, 'tab');
  await autoBackup([mine], 2000, true);
  expect(await readProjects()).toEqual([]);
  expect(await autoCopies()).toEqual([]);
});

it('starts with the examples again after the device is cleared', async () => {
  await seed();
  localStorage.setItem('ampli-demos', '1');
  expect(isFirstRun()).toBe(false);
  await clearDevice(false);
  expect(isFirstRun()).toBe(true);
});

it('erases «Мои данные» only when asked', async () => {
  await seed();
  await clearDevice(true);
  expect(localStorage.getItem('ampli-lib-v1')).toBeNull();
});

it('tells data filled from the account from data typed by hand', () => {
  const me = { name: 'Иванов Иван', email: 'ivan@mail.by', phone: '' };
  const lib = { ...emptyLib(), brand: { ...emptyLib().brand, name: me.name, email: me.email } };
  expect(libIsFrom(emptyLib(), null)).toBe(true);
  expect(libIsFrom(lib, me)).toBe(true);
  expect(libIsFrom({ ...lib, brand: { ...lib.brand, unp: '1' } }, me)).toBe(false);
  expect(libIsFrom({ ...lib, prices: { x: 1 } }, me)).toBe(false);
  expect(libIsFrom(lib, null)).toBe(false);
});
