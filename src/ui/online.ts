import { useEffect, useRef, useSyncExternalStore } from 'react';

export const DOWN_MS = 2_000;

export const isOnline = (): boolean => navigator.onLine !== false;

let shown = true;
let timer: ReturnType<typeof setTimeout> | undefined;
const subs = new Set<() => void>();

const show = (next: boolean): void => {
  clearTimeout(timer);
  timer = undefined;
  if (shown === next) return;
  shown = next;
  subs.forEach(f => f());
};
const up = (): void => show(true);
const down = (): void => {
  timer ??= setTimeout(() => show(isOnline()), DOWN_MS);
};

const subscribe = (f: () => void): (() => void) => {
  if (!subs.size) {
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
  }
  subs.add(f);
  return () => {
    subs.delete(f);
    if (subs.size) return;
    window.removeEventListener('online', up);
    window.removeEventListener('offline', down);
    clearTimeout(timer);
    timer = undefined;
  };
};

const read = (): boolean => {
  if (!subs.size) shown = isOnline();
  return shown;
};

export const useOnline = (): boolean => useSyncExternalStore(subscribe, read, () => true);

export function useBackOnline(run: () => void): void {
  const latest = useRef(run);
  useEffect(() => { latest.current = run; });
  useEffect(() => {
    const go = () => latest.current();
    window.addEventListener('online', go);
    return () => window.removeEventListener('online', go);
  }, []);
}
