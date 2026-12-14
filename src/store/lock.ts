import type { Project } from '../core/types';
import { PREMIGRATE_KEY, KEY, OLDKEY, bootIdle, mergeLists, readProjects, saveBoot, sealBoot, writeProjects } from './storage';
import { resealPhotos } from './photos';
import { createVault, forgetKey, keyMatches, lockMeta, saveLockMeta, unlockVault } from './vault';
import type { LockMeta } from './vault';
import { SCHEMA } from '../core/migrate';
import { rewriteLib } from './lib';

const dropPlainCopies = (): void => {
  for (const k of [KEY, OLDKEY, PREMIGRATE_KEY]) localStorage.removeItem(k);
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i);
    if (k?.startsWith('ampli-premigrate-')) localStorage.removeItem(k);
  }
};

async function rewriteAll(list: Project[]): Promise<Project[]> {
  const all = mergeLists(list, await readProjects(), list.map(p => p.id));
  await writeProjects(all, []);
  await resealPhotos();
  await rewriteLib();
  return all;
}

export class LockUnfinished extends Error {
  constructor() { super('lock left half done'); }
}

async function rollBack(meta: LockMeta, list: Project[], cur: string, order: string[]): Promise<void> {
  saveLockMeta({ ...meta, off: true, pending: true });
  await rewriteAll(list);
  await bootIdle();
  const p = list.find(x => x.id === cur) ?? list[0];
  if (p) saveBoot(p, order);
  saveLockMeta(null);
  forgetKey();
}

export async function enableLock(password: string, code: string, list: Project[], cur: string, order: string[]): Promise<void> {
  const prev = lockMeta();
  if (prev) {
    if (!prev.pending || !prev.off || !keyMatches()) throw new Error('lock present');
    try {
      await finishPending();
    } catch (e) {
      void e;
      throw new LockUnfinished();
    }
  }
  const meta = await createVault(password, code);
  saveLockMeta({ ...meta, pending: true });
  try {
    await rewriteAll(list);
    const p = list.find(x => x.id === cur) ?? list[0];
    if (p) await sealBoot({ schema: SCHEMA, cur: p.id, order, project: p });
    dropPlainCopies();
    saveLockMeta(meta);
  } catch (e) {
    try {
      await rollBack(meta, list, cur, order);
    } catch (e2) {
      void e2;
      throw new LockUnfinished();
    }
    throw e;
  }
}

export async function disableLock(password: string, list: Project[], cur: string, order: string[]): Promise<void> {
  const meta = lockMeta();
  if (!meta) return;
  await unlockVault(password);
  saveLockMeta({ ...meta, off: true, pending: true });
  await rewriteAll(list);
  const p = list.find(x => x.id === cur) ?? list[0];
  if (p) saveBoot(p, order);
  saveLockMeta(null);
  forgetKey();
}

export async function finishPending(): Promise<void> {
  const meta = lockMeta();
  if (!meta?.pending || !keyMatches()) return;
  await rewriteAll([]);
  if (meta.off) {
    saveLockMeta(null);
    forgetKey();
  } else {
    dropPlainCopies();
    saveLockMeta({ ...meta, pending: false });
  }
}
