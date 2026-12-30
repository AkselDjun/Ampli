import { useState } from 'react';
import { allRows } from '../../core/boards';
import type { Calc, Project } from '../../core/types';
import type { Action } from '../../store/reducer';
import type { SaleBook } from '../priceBook';
import type { PrintMode } from '../WorkSheet';
import type { SignRole } from '../../core/signs';
import { SIGN_LABEL } from '../../core/signs';
import { ORDER_MAX, baseTotal, changeList, sumMoved } from '../../core/changes';
import { dfmt, fmt, plural } from '../../core/format';
import { Tip } from '../common';
import { Button, IconButton, Pill } from '../kit';
import { Facts } from '../Facts';
import { IconPrint } from '../Icons';
import { SignPad } from '../SignPad';
import { totals } from '../Labor';
import { ExtrasTable } from './ExtrasTable';
import { hasChanges, signed } from './changes';
import { toastOk } from '../toast';

const money = (v: number): string => fmt(v, 2) + ' BYN';
export function ChangesCard({ p, a, dispatch, book, onPrint }: { p: Project; a: Calc; dispatch: (x: Action) => void; book: Pick<SaleBook, 'sale' | 'labor'>; onPrint?: (m: PrintMode) => void }) {
  const [pad, setPad] = useState<{ n: number; role: SignRole } | null>(null);
  if (!hasChanges(p)) return null;
  const changes = changeList(p.sent, allRows(a), { c: a.c, work: p.work });
  const extras = p.extras ?? [];
  const orders = p.orders ?? [];
  const sum = totals(a, p, book.sale, book.labor);
  const base = baseTotal(p);
  const moved = !changes.length && !extras.length && sumMoved(base, sum.total);
  const can = changes.length > 0 || extras.length > 0 || moved;
  const nextN = (orders[orders.length - 1]?.n ?? 0) + 1;
  const record = () => {
    dispatch({ t: 'orderAdd', total: sum.total });
    if (orders.length < ORDER_MAX) toastOk('Изменения № ' + nextN + ' записаны. Дайте заказчику их подписать');
  };
  const pending = changes.length + extras.length + (moved ? 1 : 0);
  return (
    <section className="box chg" aria-labelledby="chg-h">
      <div className="sec-row">
        <h3 className="sec-t" id="chg-h">Изменения после сметы<Tip label="Об изменениях">Всё, что поменялось после отправки сметы: группы, защита щитка, количество работ и дополнительные работы. Запишите изменения и дайте заказчику их подписать, тогда доп. работы войдут в акт сдачи-приёмки без спора.</Tip></h3>
        <Pill tone={pending ? 'warn' : 'none'}>{pending ? 'Не записано: ' + pending : 'Нет новых'}</Pill>
      </div>
      {changes.length > 0
        ? <ul className="chg-list" aria-label="Что изменилось">{changes.map(t => <li key={t}>{t}</li>)}</ul>
        : <p className="muted">{p.sent ? 'Группы не менялись с ' + dfmt(p.sent.at) + (moved ? ', но сумма другая: изменились цены, наценка или количество.' : '.') : 'Смета ещё не отправлена, поэтому изменения групп не отслеживаются.'}</p>}
      <h4 className="chg-sub">Дополнительные работы</h4>
      <ExtrasTable extras={extras} dispatch={dispatch} />
      <Facts items={[
        ['По смете', base === null ? 'не записана' : money(base), base === null],
        ['С изменениями', sum.total > 0 ? money(sum.total) : 'цены не заданы', sum.total <= 0],
        ...(base !== null && sum.total > 0 ? [['Разница', signed(sum.total - base)] as [string, string]] : [])
      ]} />
      <Button variant="primary" disabled={!can} onClick={record}>Записать изменения № {nextN}</Button>
      {orders.length > 0 && (
        <ul className="chg-orders" aria-label="Записанные изменения">
          {orders.map(o => (
            <li key={o.n}>
              <span className="chg-o-t">
                <span><b>Изменения № {o.n}</b> · {dfmt(o.at)}{o.base !== null ? ' · ' + signed(o.total - o.base) : ''}</span>
                <small>{o.lines.length + o.extras.length} {plural(o.lines.length + o.extras.length, ['пункт', 'пункта', 'пунктов'])} · {o.signs?.client ? 'заказчик подписал' : o.ok ? 'заказчик согласовал по ссылке ' + dfmt(o.ok) : 'без подписи заказчика'}</small>
              </span>
              <span className="chg-o-a">
                <Button size="sm" variant={o.signs?.client ? 'quiet' : 'tonal'} onClick={() => setPad({ n: o.n, role: 'client' })}>{o.signs?.client ? 'Подписать заново' : 'Подпись заказчика'}</Button>
                {onPrint && <IconButton label={'Печать изменений № ' + o.n} tip="Печать" onClick={() => onPrint('order')}><IconPrint /></IconButton>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {pad && <SignPad role={pad.role} open onClose={() => setPad(null)} onSave={img => { dispatch({ t: 'orderSign', n: pad.n, role: pad.role, img }); setPad(null); toastOk(SIGN_LABEL[pad.role] + ' подписал изменения № ' + pad.n); }} />}
    </section>
  );
}
