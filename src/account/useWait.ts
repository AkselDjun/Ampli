import { useCallback, useSyncExternalStore } from 'react';
import { waitLeft, watchTries } from './guard';
import type { GuardKind } from './guard';

const tick = (f: () => void): (() => void) => {
  const stop = watchTries(f);
  const t = setInterval(f, 1000);
  return () => {
    stop();
    clearInterval(t);
  };
};

export function useWait(kind: GuardKind): number {
  const left = useCallback(() => Math.ceil(waitLeft(kind) / 1000) * 1000, [kind]);
  return useSyncExternalStore(tick, left);
}
