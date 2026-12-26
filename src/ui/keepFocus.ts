const lost = (): boolean => !document.activeElement || document.activeElement === document.body;

const shown = (el: HTMLElement): boolean => el.getClientRects().length > 0;

export function keepFocus(...at: string[]): void {
  const look = (left: number): void => {
    if (lost()) {
      const el = at.flatMap(q => [...document.querySelectorAll<HTMLElement>(q)]).find(shown);
      if (el) {
        if (!el.matches('button,input,select,textarea,a[href],[tabindex]')) el.tabIndex = -1;
        el.focus({ preventScroll: true });
        return;
      }
    }
    if (left > 0) requestAnimationFrame(() => look(left - 1));
  };
  requestAnimationFrame(() => look(3));
}
