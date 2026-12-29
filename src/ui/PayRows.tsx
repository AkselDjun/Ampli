import type { Bill } from '../core/payments';
import type { Payment } from '../core/paydata';
import type { ReactNode } from 'react';
import { ruDate } from '../core/acts';
import { fmt } from '../core/format';
import { IconDone } from './Icons';
import { Meter } from './kit';
import '../styles/payments.css';

export const byn = (v: number): string => fmt(v, 2) + ' BYN';

export const pct = (v: number): string => String(v).replace('.', ',');

export const partName = (name: string, i: number): string => name.trim() || 'Часть ' + (i + 1);

export function PaySum({ bill }: { bill: Bill }) {
  const { total, left, got, over } = bill;
  if (total === null) return <p className="pay-big">Получено {byn(got)}</p>;
  return (
    <div className="pay-sum">
      <p className="pay-big">{over > 0 ? 'Переплата ' + byn(over) : left ? 'Осталось ' + byn(left) : 'Оплачено полностью'}</p>
      <Meter done={Math.max(0, got)} total={total} tone={left ? undefined : 'ok'} label={'Получено ' + byn(got) + ' из ' + byn(total)} />
      <p className="pay-of">Получено {byn(got)} из {byn(total)}</p>
    </div>
  );
}

export function PayParts({ bill, today }: { bill: Bill; today: string }) {
  if (!bill.rows.length) return null;
  return (
    <ol className="pay-parts" aria-label="Части оплаты">
      {bill.rows.map((r, i) => {
        const late = r.state !== 'paid' && !!r.due && r.due < today;
        return (
          <li key={r.id} className={r.state}>
            <span className="pay-mark" aria-hidden="true">{r.state === 'paid' ? <IconDone /> : i + 1}</span>
            <span className="pay-t">
              <b>{partName(r.name, i)}</b>
              <small className={late ? 'late' : undefined}>{[
                pct(r.share) + ' %',
                r.state === 'paid' ? 'оплачено' : r.due ? (late ? 'просрочено, было до ' : 'до ') + ruDate(r.due) : '',
                r.state === 'part' ? 'получено ' + byn(r.got) : ''
              ].filter(Boolean).join(' · ')}</small>
            </span>
            <span className="pay-n">{r.sum === null ? 'нет суммы' : byn(r.sum)}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function PayGot({ got, act }: { got: readonly Payment[]; act?: (x: Payment) => ReactNode }) {
  if (!got.length) return null;
  const rows = [...got].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  return (
    <ul className="pay-got" aria-label="Платежи">
      {rows.map(x => (
        <li key={x.id}>
          <span className="pay-t"><span>{x.back ? 'Возврат' : 'Платёж'} {ruDate(x.at)}</span>{x.note && <small>{x.note}</small>}</span>
          <span className="pay-n">{x.back ? '− ' : ''}{byn(x.sum)}</span>
          {act?.(x)}
        </li>
      ))}
    </ul>
  );
}
