import { useEffect, useLayoutEffect, useRef } from 'react';
import { isSheetHash } from '../app/deepLink';
import { markEntry } from '../app/location';

const LAYERS: { close: () => void }[] = [];
const HIST = { pushed: false, skip: false, ready: false, marked: false, base: '' };

const push = (): void => {
  if (HIST.pushed) return;
  HIST.pushed = true;
  HIST.base = window.location.hash;
  HIST.marked = markEntry({ ampliBase: true });
  try {
    window.history.pushState({ ampliLayer: true }, '');
  } catch (e) {
    void e;
  }
};

const onPop = (): void => {
  if (HIST.skip) {
    HIST.skip = false;
    return;
  }
  const hash = window.location.hash;
  if (HIST.pushed && HIST.marked && window.history.state === null && hash === HIST.base && isSheetHash(hash)) {
    markEntry({ ampliLayer: true });
    return;
  }
  HIST.pushed = false;
  if (hash !== HIST.base && isSheetHash(hash)) return;
  const top = LAYERS[LAYERS.length - 1];
  if (top) top.close();
  setTimeout(() => {
    if (LAYERS.length) push();
  }, 0);
};

export function useBackClose(open: boolean, onClose: () => void): void {
  const ref = useRef(onClose);
  useLayoutEffect(() => {
    ref.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const me = { close: () => ref.current() };
    LAYERS.push(me);
    if (!HIST.ready) {
      HIST.ready = true;
      window.addEventListener('popstate', onPop);
    }
    push();
    return () => {
      const i = LAYERS.indexOf(me);
      if (i >= 0) LAYERS.splice(i, 1);
      setTimeout(() => {
        if (!LAYERS.length && HIST.pushed) {
          HIST.pushed = false;
          HIST.skip = true;
          try {
            window.history.back();
          } catch (e) {
            void e;
          }
        }
      }, 0);
    };
  }, [open]);
}
