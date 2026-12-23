import { useState } from 'react';
import { allRows } from '../../core/boards';
import type { Calc, Project } from '../../core/types';
import type { Action } from '../../store/reducer';
import type { SaleBook } from '../priceBook';
import type { PrintMode } from '../WorkSheet';
import type { SignRole } from '../../core/signs';
import { SIGN_LABEL } from '../../core/signs';
import { baseTotal, changeList, extraSum, newExtra, sumMoved } from '../../core/changes';
import { stageOf, SENT_STAGE } from '../../core/stage';
import { dfmt, fmt, plural } from '../../core/format';
import { Err, Tip, errAttrs } from '../common';
import { fieldErr, isNumText } from '../../core/limits';
import { Button, DataTable, Facts, IconButton, MoneyInput, Pill } from '../kit';
import { IconPrint, IconTrash } from '../Icons';
import { SignPad } from '../SignPad';
import { totals } from '../Labor';
import { toastOk } from '../toast';

const money = (v: number): string => fmt(v, 2) + ' BYN';
const signed = (v: number): string => (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v), 2) + ' BYN';
const draft = (v: number | null): string => (v === null ? '' : String(v).replace('.', ','));

function DraftInput({ id, value, label, money: isMoney, onCommit }: { id: string; value: string; label: string; money?: boolean; onCommit: (v: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  const e = fieldErr(isMoney ? 'price' : 'qty', text ?? value);
  const props = {
    'aria-label': label,
    ...errAttrs(e, id),
    value: text ?? value,
    onChange: (ev: React.ChangeEvent<HTMLInputElement>) => setText(ev.target.value),
    onBlur: () => {
      if (text !== null && text !== value && (!text.trim() || isNumText(text))) onCommit(text.replace(',', '.'));
      setText(null);
    }
  };
  return (
    <>
      {isMoney ? <MoneyInput {...props} /> : <input className="price-in" type="text" inputMode="decimal" {...props} />}
      <Err e={e} id={id} />
    </>
  );
}

export function ChangesCard({ p, a, dispatch, book, onPrint }: { p: Project; a: Calc; dispatch: (x: Action) => void; book: Pick<SaleBook, 'sale' | 'labor'>; onPrint?: (m: PrintMode) => void }) {
  const [pad, setPad] = useState<{ n: number; role: SignRole } | null>(null);
  if (!((stageOf(p) >= SENT_STAGE && p.sent) || p.extras?.length || p.orders?.length)) return null;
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
    toastOk('Изменения № ' + nextN + ' записаны. Дайте заказчику их подписать');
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
      {extras.length > 0 && (
        <DataTable label="Дополнительные работы" className="chg-x" head={<><th>Работа</th><th className="num">Количество</th><th className="num">Цена</th><th className="num">Сумма, BYN</th><th><span className="vh">Удалить</span></th></>}>
          {extras.map((e, i) => (
            <tr key={e.id}>
              <td className="c-t"><input className="chg-name" type="text" maxLength={120} aria-label={'Работа ' + (i + 1)} placeholder="Что сделать" value={e.name} onChange={ev => dispatch({ t: 'extraField', id: e.id, field: 'name', value: ev.target.value })} /></td>
              <td className="num c-m">
                <span className="lb-q">
                  <DraftInput id={'e-xq-' + e.id} label={'Количество: ' + (e.name || 'работа ' + (i + 1))} value={draft(e.qty)} onCommit={v => dispatch({ t: 'extraField', id: e.id, field: 'qty', value: v })} />
                  <input className="chg-unit" type="text" maxLength={12} aria-label={'Единица: ' + (e.name || 'работа ' + (i + 1))} value={e.unit} onChange={ev => dispatch({ t: 'extraField', id: e.id, field: 'unit', value: ev.target.value })} />
                </span>
              </td>
              <td className="num c-v"><DraftInput id={'e-xp-' + e.id} money label={'Цена: ' + (e.name || 'работа ' + (i + 1))} value={draft(e.price)} onCommit={v => dispatch({ t: 'extraField', id: e.id, field: 'price', value: v })} /></td>
              <td className={'num c-m' + (e.price === null ? ' dt-nil' : '')} data-k="Сумма">{e.price === null ? '—' : fmt(extraSum(e), 2)}</td>
              <td className="c-a"><IconButton label={'Удалить: ' + (e.name || 'работа ' + (i + 1))} onClick={() => dispatch({ t: 'extraDel', id: e.id })}><IconTrash /></IconButton></td>
            </tr>
          ))}
        </DataTable>
      )}
      <Button size="sm" variant="quiet" onClick={() => dispatch({ t: 'extraAdd', items: [newExtra()] })}>+ Работа</Button>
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
