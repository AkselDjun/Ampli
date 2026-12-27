import { useId } from 'react';
import type { ComponentProps, ReactNode } from 'react';

export type ButtonVariant = 'default' | 'primary' | 'tonal' | 'ghost' | 'quiet' | 'danger';
export type ButtonSize = 'md' | 'sm';

export const cx = (...parts: (string | false | null | undefined)[]): string => parts.filter(Boolean).join(' ');

export const buttonClass = (variant: ButtonVariant = 'default', size: ButtonSize = 'md', extra?: string): string =>
  cx('btn', variant !== 'default' && variant, size === 'sm' && 'sm', extra);

export function Button({
  variant = 'default', size = 'md', className, type = 'button', busy, onClick, ...rest
}: ComponentProps<'button'> & { variant?: ButtonVariant; size?: ButtonSize; busy?: boolean }) {
  return <button type={type} className={buttonClass(variant, size, className)} aria-disabled={busy || undefined} aria-busy={busy || undefined} onClick={busy ? e => e.preventDefault() : onClick} {...rest} />;
}

export function ButtonGroup({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return <div role="group" aria-label={label} className={cx('btn-group', className)}>{children}</div>;
}

export function IconButton({
  label, tip, className, type = 'button', ...rest
}: Omit<ComponentProps<'button'>, 'aria-label'> & { label: string; tip?: string }) {
  return <button type={type} className={cx('icon-btn', className)} aria-label={label} data-tip={tip} {...rest} />;
}

export function Field({
  id, label, hint, wide, className, children
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  wide?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cx('f', wide && 'wide', className)}>
      <label className="lbl" htmlFor={id}>{label}</label>
      {children}
      {hint && <small>{hint}</small>}
    </div>
  );
}

export function DataTable({ label, className, head, foot, children }: { label: string; className?: string; head: ReactNode; foot?: ReactNode; children: ReactNode }) {
  return (
    <div className="tablewrap dt-wrap" role="region" aria-label={label} tabIndex={0}>
      <table className={cx('dt', className)}>
        <thead><tr>{head}</tr></thead>
        <tbody>{children}</tbody>
        {foot && <tfoot>{foot}</tfoot>}
      </table>
    </div>
  );
}

export function MoneyInput({ className, ...rest }: ComponentProps<'input'>) {
  return (
    <span className={cx('money-in', className)}>
      <input className="price-in" type="text" inputMode="decimal" {...rest} />
      <span className="money-u" aria-hidden="true">BYN</span>
    </span>
  );
}

export type Tone = 'ok' | 'bad' | 'warn' | 'none';

export function SumCard({ title, pill, tag = 'section', className, children }: { title: ReactNode; pill?: ReactNode; tag?: 'section' | 'aside'; className?: string; children?: ReactNode }) {
  const id = useId();
  const Tag = tag;
  return (
    <Tag className={'box wk-prog' + (className ? ' ' + className : '')} aria-labelledby={id}>
      <div className="wk-prog-h">
        <h3 id={id}>{title}</h3>
        {pill}
      </div>
      {children}
    </Tag>
  );
}

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={'pill ' + tone}>{children}</span>;
}

export function Meter({ done, total, tone, label }: { done: number; total: number; tone?: Tone; label: string }) {
  return (
    <div className="meter" role="img" aria-label={label}>
      <i className={tone && tone !== 'none' ? tone : undefined} style={{ transform: 'scaleX(' + (total ? Math.min(1, done / total) : 0) + ')' }} />
    </div>
  );
}

export function Facts({ items }: { items: [string, ReactNode, boolean?][] }) {
  return (
    <dl className="rep-facts">
      {items.map(([k, v, muted]) => <div key={k}><dt>{k}</dt><dd className={muted ? 'muted' : undefined}>{v}</dd></div>)}
    </dl>
  );
}

export function KpiStrip({ label, className, children, ...rest }: { label: string; className?: string; children: ReactNode } & Omit<ComponentProps<'section'>, 'aria-label' | 'className' | 'children'>) {
  return <section className={cx('ks', className)} aria-label={label} {...rest}>{children}</section>;
}

export function KpiCell({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('ks-c', className)}>{children}</div>;
}

export function Kpi({ label, value, unit, sub, tone, text, meter, action, onClick, className, children }: {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  sub?: ReactNode;
  tone?: Tone;
  text?: boolean;
  meter?: ReactNode;
  action?: ReactNode;
  onClick?: () => void;
  className?: string;
  children?: ReactNode;
}) {
  const body = (
    <>
      <span className={cx('ks-v', text && 'ks-t')}>{value}{unit !== undefined && <>{' '}<small>{unit}</small></>}</span>
      {sub && <span className="ks-s">{sub}</span>}
    </>
  );
  const inner = (
    <>
      <span className="ks-k">{label}</span>
      {body}
      {meter}
      {action && <span className="ks-a">{action}</span>}
      {children}
    </>
  );
  const cls = cx('ks-c', tone && tone !== 'none' && tone, className);
  return onClick ? <button type="button" className={cls} onClick={onClick}>{inner}</button> : <div className={cls}>{inner}</div>;
}
