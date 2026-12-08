import { useEffect, useState } from 'react';

const posOf = (t: EventTarget | null): { el: EventTarget | null; y: number } | null => {
  if (t === document || t === window) return { el: window, y: window.scrollY };
  if (t instanceof HTMLElement && t.classList.contains('sheet-panel')) return { el: t, y: t.scrollTop };
  return null;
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
