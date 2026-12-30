import { PHOTO_LIMIT } from '../core/photos';
import { VISIT_MAX } from '../core/visits';
import type { SignRole } from '../core/signs';
import type { Line, Photo, Project } from '../core/types';
import type { State } from './reducer';

export interface Removed {
  project: string;
  line: Line;
  at: number;
  photos?: Photo[];
}

export function removedLine(s: State, id: string): Removed | null {
  const p = s.list.find(x => x.id === s.cur);
  const at = p ? p.lines.findIndex(l => l.id === id) : -1;
  if (!p || at < 0) return null;
  return { project: p.id, line: p.lines[at], at, ...(p.photos?.some(x => x.line === id) ? { photos: p.photos } : {}) };
}

export interface Gone {
  was: Project;
  role?: SignRole;
}

const REMOVALS = ['photoDel', 'roomDel', 'roomAppDel', 'obsDel', 'extraDel', 'weakDel', 'noteDel', 'delApp', 'payDel', 'visitDel', 'floorDel', 'callReset', 'oldReset'];

export const isRemoval = (a: { t: string; img?: string | null }): boolean => REMOVALS.includes(a.t) || (a.t === 'sign' && a.img === null);

const mend = <T extends { id: string }>(now: T[] | undefined, was: T[] | undefined, fix: (x: T, old: T) => T = x => x): T[] => {
  const out = (now ?? []).map(x => {
    const old = was?.find(y => y.id === x.id);
    return old ? fix(x, old) : x;
  });
  was?.forEach((x, i) => {
    if (!out.some(y => y.id === x.id)) out.splice(i, 0, x);
  });
  return out;
};

export function bringBack(q: Project, { was, role }: Gone): Project {
  if (role) return { ...q, signs: { ...q.signs, [role]: was.signs?.[role], at: q.signs?.at ?? was.signs?.at } };
  const lines = q.lines.map(l => {
    const old = was.lines.find(x => x.id === l.id);
    if (!old) return l;
    const notes = mend(l.notes, old.notes);
    return { ...l, apps: mend(l.apps, old.apps), ...(notes.length ? { notes } : {}) };
  });
  return {
    ...q,
    lines,
    ...(was.photos ? { photos: mend(q.photos, was.photos).slice(0, PHOTO_LIMIT) } : {}),
    ...(was.rooms ? { rooms: mend(q.rooms, was.rooms, (r, old) => ({ ...r, apps: mend(r.apps, old.apps) })) } : {}),
    ...(was.pay ? { pay: { plan: mend(q.pay?.plan, was.pay.plan, (x, old) => (x.fix === undefined && old.fix !== undefined ? { ...x, fix: old.fix } : x)), got: mend(q.pay?.got, was.pay.got) } } : {}),
    ...(was.visits ? { visits: mend(q.visits, was.visits).slice(0, VISIT_MAX) } : {}),
    ...(was.extras ? { extras: mend(q.extras, was.extras) } : {}),
    ...(was.weak ? { weak: { ...was.weak, ...q.weak, pts: mend(q.weak?.pts, was.weak.pts) } } : {}),
    ...(was.floor ? { floor: mend(q.floor, was.floor) } : {}),
    ...(was.call && !q.call ? { call: was.call } : {}),
    ...(was.old && !q.old ? { old: was.old } : was.old?.obs ? { old: { ...was.old, ...q.old, obs: mend(q.old?.obs, was.old.obs) } } : {})
  };
}
