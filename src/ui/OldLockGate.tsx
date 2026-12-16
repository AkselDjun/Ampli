import { Suspense, lazy, useState } from 'react';
import type { ReactNode } from 'react';

const OLD_LOCK_KEY = 'ampli-lock';

const OldLock = lazy(() => import('./OldLock').then(m => ({ default: m.OldLock })));

const present = (): boolean => {
  try {
    return localStorage.getItem(OLD_LOCK_KEY) !== null;
  } catch (e) {
    void e;
    return false;
  }
};

export function OldLockGate({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(() => !present());
  if (open) return <>{children}</>;
  return (
    <Suspense fallback={null}>
      <OldLock onDone={() => setOpen(true)} />
    </Suspense>
  );
}
