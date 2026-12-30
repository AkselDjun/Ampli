const TRIES = 300;
const FIRST = 90;
const FLASH_MS = 1600;

const shown = (el: HTMLElement): boolean => el.getClientRects().length > 0;

function unfold(el: HTMLElement): void {
  for (let d = el.closest<HTMLDetailsElement>('details:not([open])'); d; d = d.parentElement?.closest<HTMLDetailsElement>('details:not([open])') ?? null) d.open = true;
}

const FOCUSABLE = 'button,input,select,textarea,a[href],[tabindex]';

function land(el: HTMLElement): void {
  const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
  const target = el.matches(FOCUSABLE) ? el : el.querySelector<HTMLElement>('input,button,select,textarea') ?? el;
  if (!target.matches(FOCUSABLE)) target.tabIndex = -1;
  target.focus({ preventScroll: true });
  el.classList.add('aimed');
  window.setTimeout(() => el.classList.remove('aimed'), FLASH_MS);
}

let run = 0;

export function aim(find: readonly string[], miss?: () => void): void {
  run += 1;
  const mine = run;
  const look = (n: number): void => {
    if (mine !== run) return;
    const list = n < FIRST ? find.slice(0, 1) : find;
    for (const q of list) {
      const el = document.querySelector<HTMLElement>(q);
      if (!el) continue;
      unfold(el);
      if (shown(el)) {
        requestAnimationFrame(() => { if (mine === run) land(el); });
        return;
      }
    }
    if (n < (miss ? FIRST : TRIES)) requestAnimationFrame(() => look(n + 1));
    else miss?.();
  };
  requestAnimationFrame(() => look(0));
}
