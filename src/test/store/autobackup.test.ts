import { afterEach, describe, expect, it } from 'vitest';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import { AUTO_GAP } from '../../core/autobackup';
import { AUTO_AT, allowFolder, autoBackup, autoCopies, autoCopyText, chooseFolder, folderInfo, folderSupported, forgetFolder, lastAuto, resetAutoDb } from '../../store/autobackup';
import { lastBackup } from '../../store/backup';
import { putPhoto } from '../../store/photos';
import { validateBackup } from '../../store/backup';
import { sampleProject } from '../demo';

const at = (d: number, h = 12) => new Date(2026, 11, d, h).getTime();
const project = (updated: number, name = 'Объект') => ({ ...newProject(blank(), name), created: updated, updated });

type Perm = 'granted' | 'prompt' | 'denied';
const folder = (perm: { now: Perm; asked?: Perm }) => {
  const files = new Map<string, string>();
  const handle = {
    kind: 'directory',
    name: 'Копии Ampli',
    queryPermission: async () => perm.now,
    requestPermission: async () => { perm.now = perm.asked ?? perm.now; return perm.now; },
    getFileHandle: async (name: string) => ({
      createWritable: async () => {
        let buf = '';
        return { write: async (t: string) => { buf += t; }, close: async () => { files.set(name, buf); } };
      }
    }),
    removeEntry: async (name: string) => { files.delete(name); },
    keys: async function* () { yield* [...files.keys()]; }
  };
  return { handle, files };
};
const setPicker = (v: unknown) => Object.defineProperty(window, 'showDirectoryPicker', { value: v, configurable: true, writable: true });

afterEach(() => {
  setPicker(undefined);
  resetAutoDb();
});

describe('automatic copies on the device', () => {
  it('skips samples and keeps a copy of every own project with photos', async () => {
    expect(await autoBackup([sampleProject()], at(18))).toBeNull();
    await putPhoto('ph1', new Blob(['x'], { type: 'image/jpeg' }));
    const p = { ...project(at(18) - 1000), photos: [{ id: 'ph1', tag: 'before' as const, line: '', note: '', at: at(18) }] };
    const r = await autoBackup([p, sampleProject()], at(18));
    expect(r?.day).toBe('2026-12-18');
    expect(r?.folder).toBe('none');
    expect(lastAuto()).toBe(at(18));
    expect(Number(localStorage.getItem(AUTO_AT))).toBe(at(18));
    const list = await autoCopies();
    expect(list).toEqual([expect.objectContaining({ day: '2026-12-18', at: at(18), projects: 1, photos: 1 })]);
    const text = await autoCopyText('2026-12-18');
    expect(validateBackup(JSON.parse(text as string)).size).toBe(1);
  });

  it('does not count a copy on the device as a backup file', async () => {
    await autoBackup([project(at(18) - 1000)], at(18));
    expect(lastBackup()).toBe(0);
  });

  it('waits for changes and the gap before the next copy', async () => {
    const p = project(at(18) - 1000);
    await autoBackup([p], at(18));
    expect(await autoBackup([p], at(18) + 2 * AUTO_GAP)).toBeNull();
    expect(await autoBackup([{ ...p, updated: at(18) + 10 }], at(18) + 60_000)).toBeNull();
    expect(await autoBackup([{ ...p, updated: at(18) + 10 }], at(18) + AUTO_GAP)).not.toBeNull();
    expect(await autoCopies()).toHaveLength(1);
  });

  it('keeps one copy per day for the last seven days, newest first', async () => {
    for (let d = 1; d <= 9; d++) await autoBackup([project(at(d) - 1000, 'День ' + d)], at(d));
    const list = await autoCopies();
    expect(list.map(x => x.day)).toEqual(['2026-12-09', '2026-12-08', '2026-12-07', '2026-12-06', '2026-12-05', '2026-12-04', '2026-12-03']);
    expect(await autoCopyText('2026-12-01')).toBeNull();
  });

  it('makes a copy on request even without changes', async () => {
    const p = project(at(18) - 1000);
    await autoBackup([p], at(18));
    expect(await autoBackup([p], at(18) + 1000, true)).toEqual({ day: '2026-12-18', folder: 'none' });
    expect((await autoCopies())[0].at).toBe(at(18) + 1000);
    expect(await autoBackup([sampleProject()], at(18), true)).toBeNull();
  });

  it('copes with a browser without IndexedDB', async () => {
    const keep = globalThis.indexedDB;
    (globalThis as { indexedDB?: unknown }).indexedDB = undefined;
    resetAutoDb();
    await expect(autoBackup([project(at(18) - 1000)], at(18))).resolves.toBeNull();
    await expect(autoCopies()).resolves.toEqual([]);
    (globalThis as { indexedDB?: unknown }).indexedDB = keep;
  });
});

describe('copies in a folder', () => {
  it('is offered only where the browser can write to a folder', async () => {
    expect(folderSupported()).toBe(false);
    expect(await chooseFolder()).toBeNull();
    setPicker(async () => folder({ now: 'granted' }).handle);
    expect(folderSupported()).toBe(true);
  });

  it('writes the copy to the chosen folder, keeps seven files and counts as a backup', async () => {
    const f = folder({ now: 'granted' });
    f.files.set('Смета.xlsx', 'x');
    setPicker(async () => f.handle);
    expect((await chooseFolder())?.name).toBe('Копии Ampli');
    expect(await folderInfo()).toEqual({ name: 'Копии Ampli', perm: 'granted' });
    for (let d = 1; d <= 8; d++) {
      const r = await autoBackup([project(at(d) - 1000)], at(d));
      expect(r?.folder).toBe('written');
    }
    expect([...f.files.keys()].sort()).toEqual(['ampli-autobackup-2026-12-02.json', 'ampli-autobackup-2026-12-03.json', 'ampli-autobackup-2026-12-04.json', 'ampli-autobackup-2026-12-05.json', 'ampli-autobackup-2026-12-06.json', 'ampli-autobackup-2026-12-07.json', 'ampli-autobackup-2026-12-08.json', 'Смета.xlsx']);
    expect(JSON.parse(f.files.get('ampli-autobackup-2026-12-08.json') as string).kind).toBe('backup');
    expect(lastBackup()).toBe(at(8));
  });

  it('asks for access again only from a button and keeps the copy on the device meanwhile', async () => {
    const perm = { now: 'prompt' as Perm, asked: 'granted' as Perm };
    const f = folder(perm);
    setPicker(async () => f.handle);
    await chooseFolder();
    const r = await autoBackup([project(at(18) - 1000)], at(18));
    expect(r?.folder).toBe('prompt');
    expect(f.files.size).toBe(0);
    expect(await autoCopies()).toHaveLength(1);
    expect(await allowFolder()).toBe(true);
    expect((await folderInfo())?.perm).toBe('granted');
  });

  it('reports a failed write and forgets the folder on request', async () => {
    const f = folder({ now: 'granted' });
    f.handle.getFileHandle = async () => { throw new Error('disk'); };
    setPicker(async () => f.handle);
    await chooseFolder();
    expect((await autoBackup([project(at(18) - 1000)], at(18)))?.folder).toBe('failed');
    expect(lastBackup()).toBe(0);
    await forgetFolder();
    expect(await folderInfo()).toBeNull();
    expect(await allowFolder()).toBe(false);
  });

  it('treats a cancelled folder picker as no choice', async () => {
    setPicker(async () => { throw new DOMException('cancel', 'AbortError'); });
    expect(await chooseFolder()).toBeNull();
    expect(await folderInfo()).toBeNull();
  });
});
