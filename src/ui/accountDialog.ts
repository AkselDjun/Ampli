import { useSyncExternalStore } from 'react';

export type AccountMode = 'in' | 'up' | 'clear';

let mode: AccountMode | null = null;
const subs = new Set<() => void>();

const set = (m: AccountMode | null): void => {
  mode = m;
  subs.forEach(f => f());
};

export const openAccount = (m: AccountMode = 'in'): void => set(m);
export const closeAccount = (): void => set(null);

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export const useAccountDialog = (): AccountMode | null => useSyncExternalStore(subscribe, () => mode, () => null);
