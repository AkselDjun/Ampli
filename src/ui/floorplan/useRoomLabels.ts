import { useEffect, useRef, useState } from 'react';
import type { PlanLevel, PlanRoom, SitePlan } from '../../core/planpoints';
import { isFreeName, nameIn, setRoom } from '../../core/roomplan';
import { setLevel } from '../../core/planedit';
import { useStable } from '../hold';
import { isOnline, useBackOnline } from '../online';
import { toast, toastBad } from '../toast';
import { readRoomNames, stopReading } from './roomLabels';

export interface RoomLabel {
  st: 'reading' | 'done' | 'net' | 'fail';
  names: string[];
  at: string;
}

export interface RoomLabels {
  of: (id: string) => RoomLabel | undefined;
  busy: boolean;
  unread: PlanRoom[];
  read: (img: string, r: PlanRoom) => void;
  readAll: () => void;
}

type Found = readonly [id: string, names: string[]];

const typing = (id: string): boolean => (document.activeElement as HTMLElement | null)?.dataset.room === id;

function rename(plan: SitePlan, img: string, found: readonly Found[]): { plan: SitePlan; n: number } {
  let next = plan;
  let n = 0;
  for (const [id, names] of found) {
    const k = next.levels.findIndex(lv => lv.img === img && lv.rooms?.some(r => r.id === id));
    const r = next.levels[k]?.rooms?.find(q => q.id === id);
    if (!r || names.length !== 1 || !isFreeName(r.name) || typing(id)) continue;
    next = setLevel(next, k, setRoom(next.levels[k], id, { name: nameIn(next, names[0], id) }));
    n++;
  }
  return { plan: next, n };
}

export function useRoomLabels({ open, plan, lv, image, put, commit, tell }: {
  open: boolean;
  plan: SitePlan | undefined;
  lv: PlanLevel;
  image: boolean;
  put: (next: SitePlan) => void;
  commit: (next: SitePlan) => void;
  tell: (text: string) => void;
}): RoomLabels {
  const [labels, setLabels] = useState<ReadonlyMap<string, RoomLabel>>(() => new Map());
  const [busy, setBusy] = useState(false);
  const run = useRef(0);

  const leave = useStable(() => {
    run.current++;
    stopReading();
  });
  useEffect(() => (open ? leave : undefined), [open, leave]);

  const one = async (img: string, r: PlanRoom): Promise<string[] | null> => {
    const mine = run.current;
    const mark = (st: RoomLabel['st'], names: string[] = []) => setLabels(was => new Map(was).set(r.id, { st, names, at: r.at.join() }));
    mark('reading');
    try {
      const names = await readRoomNames(img, r.at);
      mark('done', names);
      return names;
    } catch {
      if (mine === run.current) mark(isOnline() ? 'fail' : 'net');
      else setLabels(was => new Map([...was].filter(([id]) => id !== r.id)));
      return null;
    }
  };

  const apply = useStable((img: string, id: string, names: string[]) => {
    if (!plan) return;
    const next = rename(plan, img, [[id, names]]);
    if (next.n) put(next.plan);
  });
  const read = useStable((img: string, r: PlanRoom) => {
    if (!isFreeName(r.name)) return;
    void one(img, r).then(names => { if (names) apply(img, r.id, names); });
  });

  const applyAll = useStable((img: string, all: readonly (readonly [string, string[] | null])[]) => {
    if (!plan || !open) return;
    const next = rename(plan, img, all.flatMap(([id, names]): Found[] => (names ? [[id, names]] : [])));
    if (next.n) {
      commit(next.plan);
      tell('Названия взяты со снимка: ' + next.n);
      return;
    }
    if (all.some(([, names]) => !names)) {
      toastBad(isOnline() ? 'Подписи не прочитались. Попробуйте ещё раз или впишите названия вручную' : 'Подписи прочитаем, когда связь появится. Названия можно вписать вручную');
      return;
    }
    toast(all.some(([, names]) => names?.length) ? 'В комнате несколько подписей. Нажмите на неё и выберите название' : 'Подписей внутри комнат не нашлось. Впишите названия вручную');
  });
  const unread = image && lv.img ? (lv.rooms ?? []).filter(r => {
    const x = labels.get(r.id);
    return isFreeName(r.name) && x?.st !== 'reading' && !(x?.st === 'done' && (x.names.length > 0 || x.at === r.at.join()));
  }) : [];
  const readAll = () => {
    const img = lv.img;
    if (!img || busy || !unread.length) return;
    setBusy(true);
    void Promise.all(unread.map(async r => [r.id, await one(img, r)] as const)).then(all => {
      setBusy(false);
      applyAll(img, all);
    });
  };

  useBackOnline(() => {
    for (const q of plan?.levels ?? []) {
      for (const r of q.rooms ?? []) if (q.img && labels.get(r.id)?.st === 'net') read(q.img, r);
    }
  });

  return { of: id => labels.get(id), busy, unread, read, readAll };
}
