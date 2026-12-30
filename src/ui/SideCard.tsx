import '../styles/netcard.css';
import { useEffect, useRef } from 'react';
import type { ReactNode, RefObject } from 'react';
import { Tip } from './common';
import { IconBack, IconClose } from './Icons';
import { IconButton } from './kit';
import { BP, useMedia } from './media';

const tone = (v: number) => (v > 1 ? 'bad' : v > 0.9 ? 'warn' : undefined);

export function CardRow({ label, tip, tipLabel, note, tour, children }: { label: string; tip?: ReactNode; tipLabel?: string; note?: ReactNode; tour?: string; children: ReactNode }) {
  return (
    <div className="nc-r" data-tour={tour}>
      <div className="nc-l">
        <span className="nc-t">{label}{tip && <Tip label={tipLabel}>{tip}</Tip>}</span>
        {note}
      </div>
      <div className="nc-c">{children}</div>
    </div>
  );
}

export function CardTile({ label, val, unit, sub, bar, main, bad, calm }: { label: string; val: string; unit?: string; sub?: string; bar?: number; main?: boolean; bad?: boolean; calm?: boolean }) {
  return (
    <div className={'tile' + (main ? ' main' : '')}>
      <span className="lbl">{label}</span>
      <span className={'tv mono' + (bad ? ' bad' : '')}>{val}{unit && <small>{unit}</small>}</span>
      {bar !== undefined && <span className="tile-b" aria-hidden="true"><i className={calm ? undefined : tone(bar)} style={{ transform: 'scaleX(' + Math.max(0, Math.min(1, bar)) + ')' }} /></span>}
      {sub && <span className="tile-s">{sub}</span>}
    </div>
  );
}

function useCardFocus(onClose: () => void, still: boolean, phone: boolean): RefObject<HTMLHeadingElement | null> {
  const head = useRef<HTMLHeadingElement>(null);
  const hold = useRef(still);
  useEffect(() => {
    if (hold.current) return;
    const t = window.setTimeout(() => {
      if (!document.activeElement?.closest('.nrow') || phone) head.current?.focus();
    }, 0);
    return () => window.clearTimeout(t);
  }, [phone]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.sheet:not([hidden]),.tour')) onClose();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose]);
  return head;
}

export function SideCard({ title, icon, sub, pill, closeLabel, onClose, back, backTo, still = false, className, view, children }: {
  title: string;
  icon: ReactNode;
  sub: string;
  pill?: ReactNode;
  closeLabel: string;
  onClose: () => void;
  back?: () => void;
  backTo?: string;
  still?: boolean;
  className?: string;
  view?: string;
  children: ReactNode;
}) {
  const phone = useMedia(BP.tablet);
  const head = useCardFocus(onClose, still, phone);
  return (
    <section className="col col-edit" id="editor" tabIndex={-1} aria-label={title} data-tour-view={view}>
      <div className={'box ed nc' + (className ? ' ' + className : '')}>
        <div className="ed-head">
          <span className="no nc-no" aria-hidden="true">{icon}</span>
          <div className="ed-tw">
            <h2 className="nc-h" ref={head} tabIndex={-1}>{title}</h2>
            <p className="ed-sub">
              <span>{sub}</span>
              {pill}
            </p>
          </div>
          {!phone && (
            <div className="ed-acts">
              {back && <IconButton label={'Назад: ' + backTo} tip={'Назад: ' + backTo} onClick={back}><IconBack /></IconButton>}
              <IconButton label={closeLabel} tip="Закрыть" onClick={onClose}><IconClose /></IconButton>
            </div>
          )}
        </div>
        {children}
      </div>
    </section>
  );
}
