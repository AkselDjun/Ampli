import { useSyncExternalStore } from 'react';
import type { LiveInfo } from '../core/cloudtypes';

export const LIVE_CLOSE_KEY = 'ampli-live-close';

let list: LiveInfo[] | null = null;
const subs = new Set<() => void>();

export const liveLinks = (): LiveInfo[] | null => list;

export function setLiveLinks(next: LiveInfo[] | null): void {
  list = next;
  subs.forEach(f => f());
}

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export const useLiveLinks = (): LiveInfo[] | null => useSyncExternalStore(subscribe, liveLinks, liveLinks);

export interface Closing {
  uid: string;
  id: string;
  pass?: boolean;
}

export function readClosing(): Closing[] {
  try {
    const o: unknown = JSON.parse(localStorage.getItem(LIVE_CLOSE_KEY) ?? '[]');
    return Array.isArray(o) ? o.filter((x: Partial<Closing> | null): x is Closing => typeof x?.uid === 'string' && typeof x.id === 'string') : [];
  } catch (e) {
    void e;
    return [];
  }
}

const save = (all: Closing[]): void => {
  try {
    if (all.length) localStorage.setItem(LIVE_CLOSE_KEY, JSON.stringify(all));
    else localStorage.removeItem(LIVE_CLOSE_KEY);
  } catch (e) {
    void e;
  }
};

export const addClosing = (c: Closing): void => save([...readClosing().filter(x => x.id !== c.id), c]);
export const dropClosing = (id: string): void => save(readClosing().filter(x => x.id !== id));
