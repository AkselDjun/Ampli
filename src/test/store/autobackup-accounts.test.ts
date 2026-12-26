import { afterEach, expect, it } from 'vitest';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import { freshCloud } from '../../core/cloudtypes';
import { autoBackup, autoCopies, autoCopyText, claimCopies } from '../../store/autobackup';
import { forgetCloud, freeCopies, saveCloud } from '../../store/cloudstate';

const noon = (d: number) => new Date(2026, 11, d, 12).getTime();
const home = (name: string) => ({ ...newProject(blank(), name), updated: 1 });
const enter = async (uid: string) => {
  saveCloud(freshCloud(uid));
  await claimCopies(uid);
};
const seen = async () => (await Promise.all((await autoCopies()).map(c => autoCopyText(c.day)))).join();

afterEach(forgetCloud);

it('автокопии одного аккаунта не видны под другим и возвращаются вместе с ним', async () => {
  await enter('ivan');
  await autoBackup([home('Дом Ивановых')], noon(18), true);
  await enter('anna');
  expect(await autoCopies()).toEqual([]);
  expect(await autoCopyText('2026-12-18')).toBeNull();
  await autoBackup([home('Квартира Анны')], noon(18), true);
  expect(await seen()).toContain('Квартира Анны');
  expect(await seen()).not.toContain('Дом Ивановых');
  await enter('ivan');
  expect(await autoCopies()).toEqual([expect.objectContaining({ day: '2026-12-18', projects: 1 })]);
  expect(await seen()).toContain('Дом Ивановых');
});

it('автокопии, сделанные до входа, остаются у того, кто вошёл первым', async () => {
  await autoBackup([home('Гараж')], noon(18), true);
  await enter('ivan');
  expect(await seen()).toContain('Гараж');
  await enter('anna');
  expect(await autoCopies()).toEqual([]);
});

it('после удаления аккаунта автокопии видны, пока не вошёл другой человек', async () => {
  await enter('ivan');
  await autoBackup([home('Дача')], noon(18), true);
  forgetCloud();
  freeCopies('ivan');
  expect(await seen()).toContain('Дача');
  await enter('ivan2');
  expect(await seen()).toContain('Дача');
  await enter('anna');
  expect(await autoCopies()).toEqual([]);
});

it('у каждого аккаунта свои семь дней копий', async () => {
  await enter('ivan');
  for (let d = 1; d <= 7; d++) await autoBackup([home('День ' + d)], noon(d), true);
  await enter('anna');
  await autoBackup([home('Анна')], noon(20), true);
  await enter('ivan');
  expect(await autoCopies()).toHaveLength(7);
});
