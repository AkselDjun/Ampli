import { useEffect, useState } from 'react';

const posOf = (t: EventTarget | null): { el: EventTarget | null; y: number } | null => {
  if (t === document || t === window) return { el: window, y: window.scrollY };
  if (t instanceof HTMLElement && t.classList.contains('sheet-panel')) return { el: t, y: t.scrollTop };
  return null;
};

let jump: number | null = null;
let touched = false;

const HANDS = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const;
const touch = () => {
  touched = true;
  HANDS.forEach(k => window.removeEventListener(k, touch, true));
};
if (typeof window !== 'undefined') HANDS.forEach(k => window.addEventListener(k, touch, { passive: true, capture: true }));

export const jumpTo = (y: number): void => {
  jump = y;
  window.scrollTo(0, y);
};

export function useScrollHide(on: boolean, from = 80, pages = false): boolean {
  const [hide, setHide] = useState(false);
  useEffect(() => {
    if (!on) return;
    let src: EventTarget | null = window;
    let last = window.scrollY;
    const run = (e: Event) => {
      const at = pages ? posOf(e.target) : { el: window, y: window.scrollY };
      if (!at) return;
      if (at.el !== src) {
        src = at.el;
        last = at.y;
        return;
      }
      if (at.el === window && jump !== null && Math.abs(at.y - jump) < 2) {
        last = at.y;
        setHide(false);
        return;
      }
      jump = null;
      if (!touched) {
        last = at.y;
        return;
      }
      if (Math.abs(at.y - last) < 8) return;
      setHide(at.y > last && at.y > from);
      last = at.y;
    };
    const opt = { passive: true, capture: pages };
    if (pages) document.addEventListener('scroll', run, opt);
    else window.addEventListener('scroll', run, opt);
    return () => {
      if (pages) document.removeEventListener('scroll', run, opt);
      else window.removeEventListener('scroll', run, opt);
    };
  }, [on, from, pages]);
  return on && hide;
}
