import { useSyncExternalStore } from 'react';

export type TextSize = 'm' | 'l';

export const SIZE_KEY = 'ampli-size';

const subs = new Set<() => void>();

export function readSize(): TextSize {
  try {
    return localStorage.getItem(SIZE_KEY) === 'l' ? 'l' : 'm';
  } catch (e) {
    void e;
    return 'm';
  }
}

let cur: TextSize = readSize();

export function setSize(s: TextSize): void {
  cur = s;
  try {
    if (s === 'l') localStorage.setItem(SIZE_KEY, s);
    else localStorage.removeItem(SIZE_KEY);
  } catch (e) {
    void e;
  }
  if (s === 'l') document.documentElement.dataset.size = s;
  else delete document.documentElement.dataset.size;
  subs.forEach(f => f());
}

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export const useTextSize = (): [TextSize, (s: TextSize) => void] => [useSyncExternalStore(subscribe, () => cur, () => cur), setSize];
