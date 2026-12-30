import { useEffect, useRef } from 'react';
import type { Dispatch } from 'react';
import type { Project } from '../core/types';
import type { Action } from '../store/reducer';
import { emptySample } from '../store/storage';
import { bootDemos } from '../store/demos';
import { newProject } from '../core/project';
import { blank } from '../core/templates';
import { plural } from '../core/format';
import { SYNC_LOCK, readCloud, readOwn, saveCloud, saveOwn, setCloudHand, setCloudView } from '../store/cloudstate';
import { claimCopies } from '../store/autobackup';
import { dropShelf, getLibShelf, getShelf, putLibShelf, putShelf } from '../store/shelf';
import { useLib } from '../store/LibContext';
import { readLibCloud, saveLibCloud } from '../store/libcloud';
import { hasConsent, readAccount, saveAccount, saveConsent } from './account';
import { arrangeLib, syncLib } from '../cloud/libsync';
import type { LibIo } from '../cloud/libsync';
import { createEngine } from '../cloud/engine';
import type { Engine } from '../cloud/engine';
import { openPort } from '../cloud/port';
import { toast, toastWhenFree } from './toast';
import { refreshLinks, syncLinks } from '../cloud/live';
import type { LiveInfo } from '../core/cloudtypes';
import { liveLinks } from '../store/livelinks';
import { syncTeam } from '../cloud/teamsync';
import type { TeamNews } from '../cloud/teamsync';
import { mergeCrew, stampOwn } from '../store/teammarks';
import { closeTeamBox, lookedAt, teamBox, unsentAt, useTeamBox } from '../store/teambox';
import { execShort } from '../core/profile';
import { backoffMs } from '../core/backoff';
import { unsaved } from '../core/cloudsync';
import { waitNote } from '../core/netwait';
import { readNetWait, saveNetWait } from '../store/netwait';

export const PUSH_DELAY_MS = 4_000;
export const POLL_MS = 5 * 60_000;
export const ANSWER_MS = 60_000;
export const RETRY_MS = 15_000;
export const TEAM_RETRY_MS = 60_000;
const FOCUS_GAP_MS = 20_000;

export interface CloudProps {
  list: Project[];
  sync?: number;
  dispatch: Dispatch<Action>;
  stopped: boolean;
  onEstimate?: (id: string) => void;
  onAsks?: (id: string) => void;
  onTeam?: (at: TeamPlace) => void;
}

export interface TeamPlace {
  id: string;
  lead?: string;
}

const tellClash = (names: string[]): void => toast(names.length === 1
  ? 'Проект «' + names[0] + '» изменён и на другом устройстве. Сохранены обе версии'
  : names.length + ' ' + plural(names.length, ['проект изменён', 'проекта изменены', 'проектов изменены']) + ' и на другом устройстве. Сохранены обе версии каждого');

const teamNote = (n: TeamNews): string => {
  const at = '«' + n.project + '»';
  switch (n.k) {
    case 'marks': return n.who + ': ' + n.n + ' ' + plural(n.n, ['новая отметка', 'новые отметки', 'новых отметок']) + ' по объекту ' + at;
    case 'say': return 'Вопрос по объекту ' + at + '. ' + n.who + ': ' + n.text;
    case 'object': return 'Вам открыли объект ' + at;
    case 'tasks': return 'Новые задачи по объекту ' + at + ': ' + n.n;
    case 'reply': return 'Ответ на ваш вопрос по объекту ' + at + ': ' + n.text;
    case 'refused': return 'Руководитель сменил вашу роль по объекту ' + at + '. Не приняты отметки: ' + n.lost + '. Передайте их руководителю сами';
    case 'gone': return 'Объект ' + at + ' больше вам не открыт' + (n.lost ? '. Не отправлено отметок: ' + n.lost : '');
  }
};

const remind = (list: readonly Project[]): void => {
  if (document.visibilityState !== 'visible') return;
  const now = Date.now();
  const w = readNetWait();
  const text = waitNote(w, now, unsaved(list, readCloud()?.base ?? {}).length, unsentAt(teamBox()) > 0);
  if (!text) return;
  saveNetWait({ ...w, told: now });
  toastWhenFree(text);
};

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

export function CloudSync({ list, sync, dispatch, stopped, onEstimate, onAsks, onTeam }: CloudProps) {
  const goTo = useRef({ onEstimate, onAsks, onTeam });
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
    let again: ReturnType<typeof setTimeout> | undefined;
    let job: Promise<unknown> | null = null;
    let starting = false;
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
        if (!code) saveNetWait({ ok: Date.now(), told: 0 });
        if (code === 'offline') remind(latest.current.list);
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
    const tell = (links: LiveInfo[] | null) => {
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
    };
    const lookForAnswers = async () => {
      if (!engine.current || document.visibilityState !== 'visible' || Date.now() < till) return;
      const at = Date.now();
      if (!latest.current.list.some(p => (p.live?.till ?? 0) > at || p.asks?.some(x => x.till > at))) return;
      if (await refreshLinks() && live) tell(liveLinks());
    };
    const start = async () => {
      if (engine.current || starting) return;
      starting = true;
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
          sample: () => bootDemos()[0] ?? emptySample(),
          me: saveAccount,
          own: { read: readOwn, save: saveOwn },
          shelf: { get: getShelf, put: putShelf, drop: dropShelf },
          view: setCloudView,
          clash: tellClash,
          now: Date.now,
          arranged: uid => {
            void claimCopies(uid);
            return arrangeLib(uid, libIo);
          },
          join: mergeCrew,
          after: async uid => {
            const phase = await syncLib(port.ask, uid, libIo);
            const s = readLibCloud();
            setCloudView({ lib: phase, img: s?.want ?? s?.img ?? false });
            const links = await syncLinks(port.ask, uid);
            tell(links);
            await syncTeam(uid, {
              ask: port.ask,
              list: () => latest.current.list,
              base: () => readCloud()?.base ?? {},
              edit: (id, change) => dispatch({ t: 'edit', id, run: change }),
              name: () => execShort(latestLib.current.brand.name || (readAccount()?.name ?? '')),
              tell: n => {
                if (n.k === 'gone' || n.k === 'refused') toastWhenFree(teamNote(n));
                else if (lookedAt() !== n.id) toastWhenFree(teamNote(n), { tone: 'ok', label: 'Открыть', run: () => goTo.current.onTeam?.({ id: n.id, ...('lead' in n ? { lead: n.lead } : {}) }) });
              },
              now: Date.now
            }).then(() => setCloudView({ team: 'ok' }), () => {
              setCloudView({ team: 'error' });
              clearTimeout(again);
              again = setTimeout(go, TEAM_RETRY_MS);
            });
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
            closeTeamBox();
            done();
          };
        });
      });
      starting = false;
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
    const answers = setInterval(() => {
      if (engine.current) void lookForAnswers();
      else if (document.visibilityState === 'visible') void start();
    }, ANSWER_MS);
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('online', online);
    return () => {
      live = false;
      clearInterval(poll);
      clearInterval(answers);
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('online', online);
      clearTimeout(retry);
      clearTimeout(again);
      run.current = () => undefined;
      release();
    };
  }, [stopped, dispatch, libDispatch]);

  useEffect(() => { goTo.current = { onEstimate, onAsks, onTeam }; }, [onEstimate, onAsks, onTeam]);

  useEffect(() => {
    const was = latest.current;
    latest.current = { list, sync };
    if (was.sync === sync && was.list !== list) {
      for (const p of list) {
        const before = p.team?.who.length ? was.list.find(x => x.id === p.id) : undefined;
        const now = Date.now();
        if (before && stampOwn(before, p, now) !== p) dispatch({ t: 'edit', id: p.id, run: q => stampOwn(before, q, now) });
      }
    }
    engine.current?.list(list, sync);
    const t = setTimeout(() => run.current(), PUSH_DELAY_MS);
    return () => clearTimeout(t);
  }, [list, sync, dispatch]);

  const unsent = unsentAt(useTeamBox());
  useEffect(() => {
    if (!unsent) return undefined;
    const t = setTimeout(() => run.current(), PUSH_DELAY_MS);
    return () => clearTimeout(t);
  }, [unsent]);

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
