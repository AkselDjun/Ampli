import type { Project } from '../core/types';
import { referencedPhotoIds } from '../core/photos';
import { unsaved } from '../core/cloudsync';
import { dropAutoCopies } from './autobackup';
import { ASK_DRAFTS_KEY } from './askdrafts';
import { BACKUP_AT, BACKUP_SNOOZE } from './backup';
import { DEMOS_KEY } from './demos';
import { forgetCloud, readCloud } from './cloudstate';
import { LIB_KEY, emptyLib } from './lib';
import type { Lib } from './lib';
import { LIB_CLOUD_KEY } from './libcloud';
import { libData } from './libfile';
import { LIVE_CLOSE_KEY } from './livelinks';
import { PASS_CACHE_KEY } from './passcache';
import { gcPhotos, photoKeys } from './photos';
import { NET_WAIT_KEY } from './netwait';
import { NOTICES_KEY } from './noticebox';
import { PICKS_KEY, PL_KEY } from './pricelists';
import { shelved } from './shelf';
import { TEAM_DB, dropTeams, openTeam, unsentAt } from './teambox';
import { BOOT_KEY, CLEARED_KEY, DELETED_KEY, KEY, OLDKEY, closeStore, eraseProjects, readStoredProjects } from './storage';

const PREMIGRATE = 'ampli-premigrate-';

export async function notInCloud(list: Project[]): Promise<string[]> {
  const { projects } = await readStoredProjects();
  const base = readCloud()?.base ?? {};
  return [...new Set([...unsaved(list, base), ...unsaved(projects, base)])];
}

export async function crewUnsent(): Promise<boolean> {
  const uid = readCloud()?.uid;
  return !!uid && unsentAt(await openTeam(uid)) > 0;
}

export async function photosHere(list: Project[]): Promise<number> {
  const here = new Set(await photoKeys());
  return [...referencedPhotoIds(list)].filter(id => here.has(id)).length;
}

export function libIsFrom(lib: Lib, person: { name: string; email: string; phone: string } | null): boolean {
  const brand = { ...lib.brand };
  for (const f of ['name', 'email', 'phone'] as const) if (brand[f] === person?.[f]) brand[f] = '';
  return JSON.stringify(libData({ ...lib, brand })) === JSON.stringify(libData(emptyLib()));
}

export async function clearDevice(withLib: boolean): Promise<void> {
  closeStore();
  await eraseProjects();
  await gcPhotos(referencedPhotoIds(await shelved()));
  await dropAutoCopies();
  await dropTeams();
  forgetCloud();
  const old = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '').filter(k => k.startsWith(PREMIGRATE));
  [KEY, OLDKEY, BOOT_KEY, DELETED_KEY, BACKUP_AT, BACKUP_SNOOZE, LIVE_CLOSE_KEY, PASS_CACHE_KEY, ASK_DRAFTS_KEY, TEAM_DB, NET_WAIT_KEY, DEMOS_KEY, NOTICES_KEY, ...old, ...(withLib ? [LIB_KEY, LIB_CLOUD_KEY, PL_KEY, PICKS_KEY] : [])].forEach(k => localStorage.removeItem(k));
  localStorage.setItem(CLEARED_KEY, String(Date.now()));
}
