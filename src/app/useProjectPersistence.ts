import { useEffect, useRef, useState } from 'react';
import type { Dispatch } from 'react';
import type { Project } from '../core/types';
import { referencedPhotoIds } from '../core/photos';
import type { Action, State } from '../store/reducer';
import { BOOT_KEY, REVISION_KEY, clearDeleted, deletedIds, markDeleted, changes, dropLegacy, mergeLists, movedOn, ProjectConflictError, readStoredProjects, saveBoot, saveStore, storeClosed, closeStore, CLEARED_KEY, tabId, writeProjectsChecked } from '../store/storage';
import type { Boot } from '../store/storage';
import { gcPhotos, photoKeys } from '../store/photos';
import { backupDue, keepData, snoozeBackup } from '../store/backup';
import { loadLib } from '../store/lib';
import { libData } from '../store/libfile';
import { toast, toastBad, toastOk, toastWhenFree } from '../ui/toast';
import { ACCOUNT_ON } from '../ui/account';
import { backupText, exportBackup } from '../ui/download';
import type { SaveStatus } from './types';
import { useStable } from '../ui/hold';
import { PWA_ENABLED } from '../core/flags';

export const SAVE_DELAY_MS = 400;
export const SAVING_SHOWN_AFTER_MS = 300;
export const AUTO_BACKUP_DELAY_MS = 20_000;

const FULL_TEXT = 'Не удалось сохранить изменения: в браузере закончилось место. Удалите лишние проекты или фото и сохраните проект в файл.';

export interface Persistence {
  saveStatus: SaveStatus;
  ready: boolean;
  onSaved: (ok: boolean) => void;
}

export function useProjectPersistence({ boot, state, dispatch, viewOnly }: { boot: Boot; state: State; dispatch: Dispatch<Action>; viewOnly: boolean }): Persistence {
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [ready, setReady] = useState(false);
  const saveFail = useRef(false);
  const mounted = useRef(true);
  const disk = useRef({ full: false, idb: true, order: boot.order, prev: boot.source === 'empty' ? ([] as Project[]) : boot.list });
  const merged = useRef(boot.source !== 'legacy');
  const conflict = useRef(false);
  const bootMine = useRef(true);
  const revision = useRef<string | null>(null);
  const tabOwner = useRef('');
  const pendingWrite = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef({ cur: state.cur, list: state.list });
  const dirty = useRef(false);
  const seq = useRef(0);
  const removed = useRef<Set<string> | null>(null);
  const removedIds = (): Set<string> => (removed.current ??= new Set(deletedIds()));

  const onSaved = useStable((ok: boolean) => {
    if (!ok && !saveFail.current) toastBad(FULL_TEXT);
    saveFail.current = !ok;
  });

  const onConflict = useStable(() => {
    conflict.current = true;
    if (mounted.current) setSaveStatus('conflict');
    if (bootMine.current) try { localStorage.removeItem(BOOT_KEY); } catch (e) { void e; }
    toastBad('Проект изменён в другой вкладке. Обновите страницу перед продолжением работы.');
  });

  const commit = useStable((put: Project[], del: string[]): Promise<boolean> => {
    const write = pendingWrite.current.then(async () => {
      if (conflict.current) return false;
      revision.current = await writeProjectsChecked(put, del, revision.current, tabOwner.current);
      if (merged.current && (put.length || del.length)) dropLegacy();
      return true;
    });
    pendingWrite.current = write.then(() => undefined, () => undefined);
    return write;
  });

  const adoptStored = useStable(async (): Promise<boolean> => {
    const untouched = () => latest.current.list.every(p => p.sample && (!p.demo || boot.list.includes(p) || disk.current.prev.includes(p)));
    if (!untouched()) return false;
    const seen = localStorage.getItem(REVISION_KEY);
    const { projects, complete } = await readStoredProjects();
    if (!projects.length || !complete || !untouched()) return false;
    revision.current = seen;
    disk.current.prev = projects;
    if (mounted.current) dispatch({ t: 'hydrate', projects, order: projects.map(x => x.id), replace: true });
    return true;
  });

  useEffect(() => {
    mounted.current = true;
    try { revision.current = localStorage.getItem(REVISION_KEY); } catch (e) { void e; }
    tabOwner.current = tabId();
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    const onCleared = (e: StorageEvent) => {
      if (e.key !== CLEARED_KEY || !e.newValue) return;
      closeStore();
      window.location.reload();
    };
    window.addEventListener('storage', onCleared);
    return () => window.removeEventListener('storage', onCleared);
  }, []);

  useEffect(() => {
    latest.current = { cur: state.cur, list: state.list };
  }, [state.cur, state.list]);

  useEffect(() => {
    const d = disk.current;
    const legacy = boot.source === 'legacy';
    const before = photoKeys();
    before.catch(() => undefined);
    readStoredProjects()
      .then(({ projects: found, complete }) => {
        const stale = found.filter(x => removedIds().has(x.id)).map(x => x.id);
        const stored = found.filter(x => !removedIds().has(x.id));
        const known = new Map(stored.map(x => [x.id, x.updated]));
        const mine = legacy ? latest.current.list : boot.source === 'boot' ? boot.list : [];
        const newer = mine.filter(x => !removedIds().has(x.id) && !((known.get(x.id) ?? -Infinity) >= x.updated));
        d.full = true;
        d.prev = legacy ? mergeLists(newer, stored, []) : mergeLists(d.prev, stored, []);
        if (stale.length || newer.length || legacy) {
          commit(newer, stale)
            .then(ok => {
              if (!ok) return;
              clearDeleted(stale);
              if (!legacy) return;
              merged.current = true;
              dropLegacy();
            })
            .catch((error: unknown) => {
              if (error instanceof ProjectConflictError) onConflict();
              else if (legacy || newer.length) d.prev = stored;
            });
        }
        if (complete) {
          const kept = mergeLists(latest.current.list, stored, []);
          (ACCOUNT_ON ? import('../store/shelf').then(m => m.shelved()) : Promise.resolve([]))
            .then(away => gcPhotos(referencedPhotoIds([...kept, ...away]), before))
            .catch(() => undefined);
        }
        if (!mounted.current) return;
        dispatch({ t: 'hydrate', projects: stored, order: d.order, replace: boot.source === 'empty' });
        setReady(true);
      })
      .catch(() => {
        d.idb = false;
        if (legacy) d.full = true;
        if (!mounted.current) return;
        const partial = !legacy && d.order.length > 1;
        if (partial) toast('Не удалось открыть хранилище браузера. Сейчас виден только текущий проект, остальные вернутся после перезагрузки', { tone: 'bad', label: 'Перезагрузить', run: () => window.location.reload() });
        setReady(!partial);
      });
  }, [boot, dispatch, commit, onConflict]);

  const asked = useRef(false);
  useEffect(() => {
    if (viewOnly || asked.current || !state.list.some(x => !x.sample)) return;
    asked.current = true;
    keepData().catch(() => undefined);
  }, [state.list, viewOnly]);

  useEffect(() => {
    if (viewOnly) return;
    const t = setTimeout(() => {
      if (!backupDue(latest.current.list)) return;
      snoozeBackup();
      toastWhenFree('Резервная копия проектов не сохранялась больше недели', {
        label: 'Сохранить',
        run: () => { void exportBackup(latest.current.list, Date.now(), libData(loadLib())).then(done => done ? toastOk(backupText(done)) : toastBad('Не удалось подготовить резервную копию')); }
      });
    }, 6000);
    return () => clearTimeout(t);
  }, [viewOnly]);

  const folderTold = useRef(false);
  useEffect(() => {
    if (!PWA_ENABLED || viewOnly) return;
    const t = setTimeout(() => {
      void import('../store/autobackup').then(async m => {
        const r = await m.autoBackup(latest.current.list);
        if (!r || folderTold.current || (r.folder !== 'prompt' && r.folder !== 'failed')) return;
        folderTold.current = true;
        if (r.folder === 'failed') {
          toastBad('Не удалось записать автокопию в папку. Копия осталась в браузере');
          return;
        }
        toastWhenFree('Автокопия сохранена в браузере. Разрешите запись, чтобы она попала и в папку', {
          label: 'Разрешить',
          run: () => {
            void m.allowFolder().then(async ok => {
              if (!ok) {
                toastBad('Запись в папку не разрешена. Копии остаются в браузере');
                return;
              }
              const again = await m.autoBackup(latest.current.list, Date.now(), true);
              if (again?.folder === 'written') toastOk('Автокопия записана в папку');
              else toastBad('Не удалось записать автокопию в папку. Копия осталась в браузере');
            });
          }
        });
      }).catch(() => undefined);
    }, AUTO_BACKUP_DELAY_MS);
    return () => clearTimeout(t);
  }, [state.list, viewOnly]);

  const flush = useStable(() => {
    if (!dirty.current) return;
    dirty.current = false;
    const d = disk.current;
    if (conflict.current || storeClosed()) return;
    const { cur: curId, list } = latest.current;
    const n = ++seq.current;
    const slow = setTimeout(() => {
      if (mounted.current && n === seq.current) setSaveStatus('saving');
    }, SAVING_SHOWN_AFTER_MS);
    const finish = (status: SaveStatus) => {
      clearTimeout(slow);
      if (mounted.current && n === seq.current) setSaveStatus(status);
    };
    const ids = list.map(x => x.id);
    const gone = new Set(d.prev.map(x => x.id).filter(id => !ids.includes(id)));
    d.order = d.full ? ids : [...d.order.filter(id => !gone.has(id)), ...ids.filter(id => !d.order.includes(id))];
    const bootOk = d.idb && movedOn(revision.current, tabOwner.current) ? false : saveBoot(list.find(x => x.id === curId) as Project, d.order);
    bootMine.current = bootOk;
    const fallback = () => {
      const ok = d.full ? saveStore({ cur: curId, list }) : bootOk;
      onSaved(ok);
      finish(ok ? 'saved' : 'error');
    };
    if (!d.idb) {
      fallback();
      return;
    }
    const { put, del } = changes(d.prev, list);
    put.forEach(x => removedIds().delete(x.id));
    clearDeleted(put.map(x => x.id));
    del.forEach(id => removedIds().add(id));
    markDeleted(del);
    d.prev = list;
    commit(put, del)
      .then(ok => {
        if (!ok) {
          clearTimeout(slow);
          return;
        }
        clearDeleted(del);
        onSaved(true);
        finish('saved');
      })
      .catch((error: unknown) => {
        if (error instanceof ProjectConflictError) {
          clearTimeout(slow);
          void adoptStored().catch(() => false).then(ok => { if (!ok) onConflict(); });
          return;
        }
        d.prev = [];
        fallback();
      });
  });

  const shape = useRef('');
  useEffect(() => {
    if (viewOnly) return;
    dirty.current = true;
    const next = state.cur + '|' + state.list.map(x => x.id).join(',');
    if (next !== shape.current) {
      shape.current = next;
      flush();
      return;
    }
    const t = setTimeout(flush, SAVE_DELAY_MS);
    return () => clearTimeout(t);
  }, [state.cur, state.list, viewOnly, flush]);

  useEffect(() => {
    const onHidden = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHidden);
      flush();
    };
  }, [flush]);

  return { saveStatus, ready, onSaved };
}
