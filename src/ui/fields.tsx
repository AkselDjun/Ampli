import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { Err, Seg, Stepper, Tip, errAttrs } from './common';
import { IconDown } from './Icons';
import { cx } from './kit';
import type { FieldErr } from '../core/limits';

export function FieldLabel({ id, label, tip, tipLabel }: { id?: string; label: ReactNode; tip?: ReactNode; tipLabel?: string }) {
  if (!tip) return <span className="lbl" id={id}>{label}</span>;
  return (
    <span className="lbl-row">
      <span className="lbl" id={id}>{label}</span>
      <Tip label={tipLabel}>{tip}</Tip>
    </span>
  );
}

export function ChoiceField<T extends string | number>({
  name, label, tip, tipLabel, value, items, onChange, note, className, tour
}: {
  name: string;
  label: ReactNode;
  tip?: ReactNode;
  tipLabel?: string;
  value: T;
  items: [T, string][];
  onChange: (v: T) => void;
  note?: ReactNode;
  className?: string;
  tour?: string;
}) {
  const id = useId();
  return (
    <div className={cx('f', className)} data-tour={tour}>
      <FieldLabel id={id} label={label} tip={tip} tipLabel={tipLabel} />
      <Seg<T> name={name} labelledBy={id} value={value} items={items} onChange={onChange} />
      {note && <small className="muted">{note}</small>}
    </div>
  );
}

export function StepField({
  label, aria, tip, tipLabel, value, d, min, max, step, less, more, onChange, onStep, err, className, tour
}: {
  label: ReactNode;
  aria: string;
  tip?: ReactNode;
  tipLabel?: string;
  value: string | number;
  d: number;
  min?: number;
  max?: number;
  step?: number | string;
  less?: string;
  more?: string;
  onChange: (v: string) => void;
  onStep: (d: number) => void;
  err?: FieldErr | null;
  className?: string;
  tour?: string;
}) {
  const errId = useId();
  return (
    <div className={cx('f', className)} data-tour={tour}>
      <FieldLabel label={label} tip={tip} tipLabel={tipLabel} />
      <Stepper value={value} d={d} min={min} max={max} step={step} label={aria} less={less} more={more} onChange={onChange} onStep={onStep} err={err} errId={errId} />
      <Err e={err} id={errId} />
    </div>
  );
}

export function Empty({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('empty', className)}>
      <p className="empty-t">{children}</p>
      {action && <div className="empty-a">{action}</div>}
    </div>
  );
}

export function AddChips<K extends string>({ label, items, onAdd }: { label: string; items: [K, string][]; onAdd: (k: K) => void }) {
  return (
    <div className="chips room-add" role="group" aria-label={label}>
      {items.map(([k, text]) => (
        <button key={k} className="chip" type="button" onClick={() => onAdd(k)}>+ {text}</button>
      ))}
    </div>
  );
}

export function SecTitle({ id, tip, tipLabel, children }: { id?: string; tip?: ReactNode; tipLabel?: string; children: ReactNode }) {
  if (!tip) return <h3 className="sec-t" id={id}>{children}</h3>;
  return (
    <div className="sec-tip">
      <h3 className="sec-t" id={id}>{children}</h3>
      <Tip label={tipLabel}>{tip}</Tip>
    </div>
  );
}

export function Disclosure({
  title, summary, open, onToggle, defaultOpen = false, className, bodyTag = 'div', bodyClass = 'fold-in-b', children
}: {
  title: ReactNode;
  summary?: ReactNode;
  open?: boolean;
  onToggle?: (v: boolean) => void;
  defaultOpen?: boolean;
  className?: string;
  bodyTag?: 'div' | 'dl';
  bodyClass?: string;
  children: ReactNode;
}) {
  const [own, setOwn] = useState(defaultOpen);
  const on = open ?? own;
  const Body = bodyTag;
  const toggle = () => {
    if (open === undefined) setOwn(!on);
    onToggle?.(!on);
  };
  return (
    <div className={cx('blk fold-in', className)}>
      <button className="why-t" type="button" aria-expanded={on} onClick={toggle}>
        <span>{title}</span>
        <small className="muted">{summary}</small>
        <IconDown />
      </button>
      <Body className={bodyClass} hidden={!on}>{children}</Body>
    </div>
  );
}

export function PickRow({ id, label, value, auto, items, onChange }: { id: string; label: string; value: string; auto: string; items: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div className="f set-row">
      <label className="lbl" htmlFor={id}>{label}</label>
      <select id={id} value={value} data-auto={value === '' ? '' : undefined} onChange={e => onChange(e.target.value)}>
        <option value="">{'Авто: ' + auto}</option>
        {items.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </div>
  );
}

export function UnitField({
  label, aria, unit, value, onChange, err, inputMode = 'decimal', placeholder, row, className
}: {
  label: ReactNode;
  aria: string;
  unit: string;
  value: string | number | undefined;
  onChange: (v: string) => void;
  err?: FieldErr | null;
  inputMode?: 'decimal' | 'numeric';
  placeholder?: string;
  row?: boolean;
  className?: string;
}) {
  const id = useId();
  const errId = useId();
  return (
    <div className={cx('f', row && 'set-row', className)}>
      <label className="lbl" htmlFor={id}>{label}</label>
      <span className="fld" data-sfx={unit}>
        <input id={id} type="text" inputMode={inputMode} aria-label={aria} placeholder={placeholder} {...errAttrs(err, errId)} value={String(value ?? '')} onChange={e => onChange(e.target.value)} />
      </span>
      <Err e={err} id={errId} />
    </div>
  );
}
