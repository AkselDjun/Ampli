import { Suspense, lazy, useEffect, useLayoutEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { LOCK_KEY, forgetKey, keyMatches, lockEnabled, lockPresent, lockVault, vaultOpen } from '../store/vault';
import { prepareLockedBoot } from '../store/storage';
import { prepareLockedLib } from '../store/lib';

export const LOCK_EVENT = 'ampli-lock';
export const AUTO_LOCK_MS = 5 * 60 * 1000;

const LockScreen = lazy(() => import('./LockScreen').then(m => ({ default: m.LockScreen })));

export function lockNow(): void {
  window.dispatchEvent(new Event(LOCK_EVENT));
}

const setInert = (on: boolean): void => {
  for (const el of Array.from(document.body.children)) {
    if (el instanceof HTMLElement && !el.classList.contains('lock')) el.inert = on;
  }
};

export function LockGate({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(() => !lockPresent() || vaultOpen());
  const [shut, setShut] = useState(false);
  const [other, setOther] = useState(false);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== LOCK_KEY && e.key !== null) return;
      if (!lockPresent()) {
        forgetKey();
        setShut(false);
        setOpen(true);
        return;
      }
      if (!lockEnabled() || keyMatches()) return;
      forgetKey();
      if (!open) return;
      setOther(true);
      setShut(true);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    let hiddenAt = 0;
    const lock = () => {
      if (!lockEnabled()) return;
      setOther(false);
      setShut(true);
      void lockVault();
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt >= AUTO_LOCK_MS) lock();
    };
    window.addEventListener(LOCK_EVENT, lock);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener(LOCK_EVENT, lock);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [open]);
  useLayoutEffect(() => {
    setInert(shut);
    return () => setInert(false);
  }, [shut]);
  if (!open) {
    return (
      <Suspense fallback={null}>
        <LockScreen onOpen={async () => {
          await prepareLockedBoot();
          await prepareLockedLib();
          const { finishPending } = await import('../store/lock');
          await finishPending().catch(() => undefined);
          setOpen(true);
        }} />
      </Suspense>
    );
  }
  return (
    <>
      {children}
      {shut && createPortal(<Suspense fallback={null}><LockScreen other={other} onOpen={() => setShut(false)} /></Suspense>, document.body)}
    </>
  );
}
