import { useSyncExternalStore } from 'react';

let n = 0;
const subs = new Set<() => void>();

export function setNoticeCount(next: number): void {
  if (next === n) return;
  n = next;
  subs.forEach(f => f());
}

const count = (): number => n;

const subscribe = (f: () => void): (() => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export const useNoticeCount = (): number => useSyncExternalStore(subscribe, count);
