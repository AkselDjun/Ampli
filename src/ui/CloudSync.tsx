import { useEffect, useRef } from 'react';
import type { Dispatch } from 'react';
import type { Project } from '../core/types';
import type { Action } from '../store/reducer';
import { newProject, sampleProject } from '../core/project';
import { blank } from '../core/templates';
import { plural } from '../core/format';
import { SYNC_LOCK, readCloud, readOwn, saveCloud, saveOwn, setCloudView } from '../store/cloudstate';
import { dropShelf, getShelf, putShelf } from '../store/shelf';
import { saveAccount } from './account';
import { createEngine } from '../cloud/engine';
import type { Engine } from '../cloud/engine';
import { openPort } from '../cloud/port';
import { toast } from './toast';

export const PUSH_DELAY_MS = 4_000;
export const POLL_MS = 5 * 60_000;
const FOCUS_GAP_MS = 20_000;

export interface CloudProps {
  list: Project[];
  sync?: number;
  dispatch: Dispatch<Action>;
  stopped: boolean;
}

const tellClash = (names: string[]): void => toast(names.length === 1
  ? 'Проект «' + names[0] + '» изменён и на другом устройстве. Сохранены обе версии'
  : names.length + ' ' + plural(names.length, ['проект изменён', 'проекта изменены', 'проектов изменены']) + ' и на другом устройстве. Сохранены обе версии каждого');

const alone = (run: () => Promise<void>): Promise<boolean> =>
  (navigator.locks as LockManager | undefined | null)
    ? new Promise(done => {
      void navigator.locks.request(SYNC_LOCK, { ifAvailable: true }, async lock => {
        done(!!lock);
        if (lock) await run();
      }).catch(() => done(false));
    })
    : Promise.resolve().then(() => {
      void run();
      return true;
    });

export function CloudSync({ list, sync, dispatch, stopped }: CloudProps) {
  const engine = useRef<Engine | null>(null);
  const latest = useRef({ list, sync });

  useEffect(() => {
    if (stopped) {
      setCloudView({ phase: 'conflict' });
      return;
    }
    let live = true;
    let last = 0;
    let release: () => void = () => undefined;
    const go = () => {
      last = Date.now();
      void engine.current?.run();
    };
    const start = async () => {
      if (engine.current) return;
      const mine = await alone(() => {
        if (!live) return Promise.resolve();
        const port = openPort();
        const e = createEngine({
          port,
          read: readCloud,
          save: saveCloud,
          apply: (n, from, next) => dispatch({ t: 'sync', n, from, list: next }),
          empty: () => newProject(blank(), 'Новый проект'),
          sample: sampleProject,
          me: saveAccount,
          own: { read: readOwn, save: saveOwn },
          shelf: { get: getShelf, put: putShelf, drop: dropShelf },
          view: setCloudView,
          clash: tellClash,
          now: Date.now
        });
        e.list(latest.current.list, latest.current.sync);
        engine.current = e;
        go();
        return new Promise<void>(done => {
          release = () => {
            e.stop();
            port.close();
            engine.current = null;
            done();
          };
        });
      });
      if (!mine && live) setCloudView({ phase: 'other-tab' });
    };
    const onShow = () => {
      if (document.visibilityState !== 'visible') {
        if (engine.current) go();
      } else if (!engine.current) void start();
      else if (Date.now() - last > FOCUS_GAP_MS) go();
    };
    void start();
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') go();
    }, POLL_MS);
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('online', go);
    return () => {
      live = false;
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('online', go);
      release();
    };
  }, [stopped, dispatch]);

  useEffect(() => {
    latest.current = { list, sync };
    engine.current?.list(list, sync);
    const t = setTimeout(() => { void engine.current?.run(); }, PUSH_DELAY_MS);
    return () => clearTimeout(t);
  }, [list, sync]);

  return null;
}
