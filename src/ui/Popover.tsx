import { useEffect, useRef, useState } from 'react';
import type { FocusEvent, ReactNode } from 'react';
import { Button } from './kit';
import { usePopLayer } from './menu';

export function useAway(open: boolean, inside: (t: Node) => boolean, close: () => void) {
  const fn = useRef({ inside, close });
  useEffect(() => { fn.current = { inside, close }; });
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!fn.current.inside(e.target as Node)) fn.current.close();
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
}

export function Pop({ label, plain, className, face, children }: { label: string; plain?: boolean; className: string; face: ReactNode; children: ReactNode | ((close: () => void) => ReactNode) }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const inside = (t: Node | null) => !!t && (!!box.current?.contains(t) || !!btn.current?.contains(t));
  usePopLayer(open, btn, box);
  useAway(open, inside, () => setOpen(false));
  useEffect(() => {
    if (open) box.current?.focus({ preventScroll: true });
  }, [open]);
  const back = () => {
    setOpen(false);
    btn.current?.focus({ preventScroll: true });
  };
  const onBlur = (e: FocusEvent) => {
    if (e.relatedTarget && !inside(e.relatedTarget as Node)) setOpen(false);
  };
  return (
    <>
      <button type="button" ref={btn} className={className} aria-haspopup="dialog" aria-expanded={open} aria-label={plain ? undefined : label} onClick={() => setOpen(!open)}>{face}</button>
      {open && (
        <div ref={box} popover="manual" className="lpop" role="dialog" aria-label={label} tabIndex={-1} onBlur={onBlur} onKeyDown={e => {
          if (e.key !== 'Escape') return;
          e.preventDefault();
          e.stopPropagation();
          back();
        }}>
          {typeof children === 'function' ? children(() => setOpen(false)) : children}
          <Button className="lpop-x" onClick={back}>Закрыть</Button>
        </div>
      )}
    </>
  );
}
