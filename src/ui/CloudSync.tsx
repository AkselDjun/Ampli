import { useEffect, useRef } from 'react';
import type { Dispatch } from 'react';
import type { Project } from '../core/types';
import type { Action } from '../store/reducer';
import { newProject, sampleProject } from '../core/project';
import { blank } from '../core/templates';
import { plural } from '../core/format';
import { SYNC_LOCK, readCloud, readOwn, saveCloud, saveOwn, setCloudHand, setCloudView } from '../store/cloudstate';
import { dropShelf, getLibShelf, getShelf, putLibShelf, putShelf } from '../store/shelf';
import { useLib } from '../store/LibContext';
import { readLibCloud, saveLibCloud } from '../store/libcloud';
import { hasConsent, saveAccount, saveConsent } from './account';
import { arrangeLib, syncLib } from '../cloud/libsync';
import type { LibIo } from '../cloud/libsync';
import { createEngine } from '../cloud/engine';
import type { Engine } from '../cloud/engine';
import { openPort } from '../cloud/port';
import { toast, toastWhenFree } from './toast';
import { syncLinks } from '../cloud/live';
import { backoffMs } from '../core/backoff';

export const PUSH_DELAY_MS = 4_000;
export const POLL_MS = 5 * 60_000;
export const RETRY_MS = 15_000;
const FOCUS_GAP_MS = 20_000;

export interface CloudProps {
  list: Project[];
  sync?: number;
  dispatch: Dispatch<Action>;
  stopped: boolean;
  onEstimate?: (id: string) => void;
  onAsks?: (id: string) => void;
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

export function CloudSync({ list, sync, dispatch, stopped, onEstimate, onAsks }: CloudProps) {
  const goTo = useRef({ onEstimate, onAsks });
  const told = useRef(new Map<string, number>());
  const engine = useRef<Engine | null>(null);
  const latest = useRef({ list, sync });
  const { lib, dispatch: libDispatch } = useLib();
  const latestLib = useRef(lib);
  const libWaits = useRef<(() => void)[]>([]);
  const run = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (stopped) {
      setCloudView({ phase: 'conflict' });
      return;
    }
    let live = true;
    let last = 0;
    let release: () => void = () => undefined;
    let fails = 0;
    let till = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let job: Promise<unknown> | null = null;
    const now = () => {
      const e = engine.current;
      if (!e) return;
      clearTimeout(retry);
      last = Date.now();
      till = 0;
      const mine = e.run();
      if (mine === job) return;
      job = mine;
      void mine.then(code => {
        if (job === mine) job = null;
        if (!live) return;
        if (!code || code === 'signed-out' || code === 'unverified') {
          fails = 0;
          return;
        }
        fails += 1;
        const wait = backoffMs(fails, RETRY_MS, POLL_MS);
        till = Date.now() + wait;
        retry = setTimeout(now, wait);
      });
    };
    const go = () => {
      if (Date.now() >= till) now();
    };
    const online = () => {
      fails = 0;
      now();
    };
    run.current = go;
    const start = async () => {
      if (engine.current) return;
      const mine = await alone(() => {
        if (!live) return Promise.resolve();
        const port = openPort();
        const libIo: LibIo = {
          read: readLibCloud,
          save: saveLibCloud,
          current: () => latestLib.current,
          put: a => new Promise(done => {
            libWaits.current.push(done);
            libDispatch(a);
          }),
          allowed: hasConsent,
          agree: () => saveConsent(),
          getShelf: getLibShelf,
          putShelf: putLibShelf,
          now: Date.now
        };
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
          now: Date.now,
          arranged: uid => arrangeLib(uid, libIo),
          after: async uid => {
            const phase = await syncLib(port.ask, uid, libIo);
            const s = readLibCloud();
            setCloudView({ lib: phase, img: s?.want ?? s?.img ?? false });
            const links = await syncLinks(port.ask, uid);
            const answered = (id: string | undefined, got: number | undefined): boolean => {
              const n = links?.find(l => l.id === id)?.n ?? 0;
              if (!id || n <= Math.max(got ?? 0, told.current.get(id) ?? 0)) return false;
              told.current.set(id, n);
              return true;
            };
            for (const p of latest.current.list) {
              if (answered(p.live?.id, p.live?.got)) toastWhenFree('Заказчик ответил по смете «' + p.name + '»', { tone: 'ok', label: 'Открыть смету', run: () => goTo.current.onEstimate?.(p.id) });
              for (const x of p.asks ?? []) if (answered(x.id, x.got)) toastWhenFree('«' + x.shop + '» прислал цены для проекта «' + p.name + '»', { tone: 'ok', label: 'Сравнить цены', run: () => goTo.current.onAsks?.(p.id) });
            }
          }
        });
        e.list(latest.current.list, latest.current.sync);
        engine.current = e;
        setCloudHand({ flush: () => e.run(), ask: port.ask, leave: async () => (await port.ask({ do: 'leave' })).ok });
        go();
        return new Promise<void>(done => {
          release = () => {
            setCloudHand(null);
            e.stop();
            port.close();
            libWaits.current.splice(0).forEach(done => done());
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
    window.addEventListener('online', online);
    return () => {
      live = false;
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('online', online);
      clearTimeout(retry);
      run.current = () => undefined;
      release();
    };
  }, [stopped, dispatch, libDispatch]);

  useEffect(() => { goTo.current = { onEstimate, onAsks }; }, [onEstimate, onAsks]);

  useEffect(() => {
    latest.current = { list, sync };
    engine.current?.list(list, sync);
    const t = setTimeout(() => run.current(), PUSH_DELAY_MS);
    return () => clearTimeout(t);
  }, [list, sync]);

  const { brand, prices, labor, tiers, defs, shops, templates } = lib;
  useEffect(() => {
    latestLib.current = lib;
    libWaits.current.splice(0).forEach(done => done());
  }, [lib]);
  useEffect(() => {
    const t = setTimeout(() => run.current(), PUSH_DELAY_MS);
    return () => clearTimeout(t);
  }, [brand, prices, labor, tiers, defs, shops, templates]);

  return null;
}
