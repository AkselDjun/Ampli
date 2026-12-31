import { tell } from '../cloud/tell';

export type HostMessage = { height: number } | { title: string } | { close: true } | { leave: true } | { entered: boolean } | { clear: true };

export const tellHost = (m: HostMessage): void => tell(window.parent, { from: 'account', ...m });

export function linkHost(root: HTMLElement): void {
  new ResizeObserver(() => tellHost({ height: Math.ceil(document.body.getBoundingClientRect().height) })).observe(root);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') tellHost({ close: true });
    if (e.key !== 'Tab' || e.shiftKey) return;
    const last = Array.from(root.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled])')).pop();
    if (last && document.activeElement !== last) return;
    e.preventDefault();
    tellHost({ leave: true });
  });
}
