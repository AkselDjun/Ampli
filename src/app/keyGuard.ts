export function stopHeldEnter(e: KeyboardEvent): void {
  if (e.repeat && e.key === 'Enter' && e.target instanceof Element && e.target.closest('button,summary,[role="button"]')) e.preventDefault();
}

export const installKeyGuard = (w: Window): void => w.addEventListener('keydown', stopHeldEnter, true);
