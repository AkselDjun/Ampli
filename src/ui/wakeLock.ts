import { useEffect } from 'react';

export function useWakeLock(on: boolean): void {
  useEffect(() => {
    const api = typeof navigator === 'undefined' ? undefined : navigator.wakeLock;
    if (!on || !api) return;
    let live = true;
    let lock: WakeLockSentinel | null = null;
    const drop = (l: WakeLockSentinel) => { l.release().catch(() => undefined); };
    const take = () => {
      if (!live || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      api.request('screen').then(l => {
        if (!live || (lock && !lock.released)) drop(l);
        else lock = l;
      }, () => undefined);
    };
    take();
    document.addEventListener('visibilitychange', take);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', take);
      if (lock) drop(lock);
    };
  }, [on]);
}
