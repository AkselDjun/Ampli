import { useSyncExternalStore } from 'react';

export const TEAM_KEY = 'ampli-team';

export const hasTeam = (): boolean => {
  try {
    return !!localStorage.getItem(TEAM_KEY);
  } catch (e) {
    void e;
    return false;
  }
};

export function flagTeam(uid: string): void {
  if (hasTeam() === !!uid) return;
  try {
    if (uid) localStorage.setItem(TEAM_KEY, uid);
    else localStorage.removeItem(TEAM_KEY);
  } catch (e) {
    void e;
  }
  window.dispatchEvent(new Event('storage'));
}

const subscribe = (f: () => void) => {
  window.addEventListener('storage', f);
  return () => window.removeEventListener('storage', f);
};

export const useHasTeam = (): boolean => useSyncExternalStore(subscribe, hasTeam, () => false);
