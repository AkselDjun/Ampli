import { expect, it, vi } from 'vitest';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import { SCHEMA } from '../../core/migrate';
import { BOOT_KEY, PREMIGRATE_KEY, REVISION_KEY, keepPremigration, movedOn, readProjects, saveBoot, writeProjectsChecked } from '../../store/storage';
import { CLOUD_KEY, saveCloud } from '../../store/cloudstate';
import { freshCloud } from '../../core/cloudtypes';

const proj = (name: string) => newProject(blank(), name);
const copies = (): string[] => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) as string).filter(k => k.startsWith('ampli-premigrate-')).sort();
const oldCopy = (v: number): void => localStorage.setItem('ampli-premigrate-' + v, JSON.stringify({ at: 1, schema: v, list: [{ ...proj('a'), schema: v - 1 }] }));
const full = (free: () => boolean): void => {
  const set = localStorage.setItem.bind(localStorage);
  vi.spyOn(localStorage, 'setItem').mockImplementation((k, v) => {
    if (!free()) throw new DOMException('full', 'QuotaExceededError');
    set(k, v);
  });
};

it('после смены схемы остаётся одна копия проектов', () => {
  for (let v = SCHEMA - 5; v < SCHEMA; v++) oldCopy(v);
  keepPremigration([{ ...proj('b'), schema: SCHEMA - 1 }]);
  expect(copies()).toEqual([PREMIGRATE_KEY]);
});

it('без миграции остаётся самая новая из старых копий', () => {
  oldCopy(9);
  oldCopy(12);
  oldCopy(30);
  keepPremigration([proj('b')]);
  expect(copies()).toEqual(['ampli-premigrate-30']);
});

it('если место занято старой копией, новая встаёт на её место', () => {
  oldCopy(30);
  full(() => localStorage.getItem('ampli-premigrate-30') === null);
  keepPremigration([{ ...proj('b'), schema: SCHEMA - 1 }]);
  expect(copies()).toEqual([PREMIGRATE_KEY]);
});

it('текущий проект и отметки аккаунта важнее копии до миграции', () => {
  oldCopy(30);
  full(() => copies().length === 0);
  expect(saveBoot(proj('b'), [])).toBe(true);
  expect(localStorage.getItem(BOOT_KEY)).toContain('"b"');
  oldCopyBack();
  expect(saveCloud(freshCloud('u1'))).toBe(true);
  expect(localStorage.getItem(CLOUD_KEY)).toContain('u1');
});

const oldCopyBack = (): void => {
  vi.mocked(localStorage.setItem).mockRestore();
  oldCopy(30);
  full(() => copies().length === 0);
};

it('о незаписанной отметке аккаунта известно вызвавшему', () => {
  full(() => false);
  expect(saveCloud(freshCloud('u1'))).toBe(false);
});

it('записанный проект не считается потерянным, если не записалась отметка для вкладок', async () => {
  const p = proj('a');
  localStorage.setItem(REVISION_KEY, 'other:1');
  full(() => false);
  const mine = await writeProjectsChecked([p], [], 'other:1', 'me');
  expect((await readProjects()).map(x => x.id)).toEqual([p.id]);
  expect(movedOn(mine, 'me')).toBe(false);
  expect(movedOn('other:1', 'other')).toBe(true);
});
