import type { Acts } from '../core/types';
import type { EstimateShare } from '../core/links';
import type { LiveReply } from './EstimateView';
import type { CabBill, CabOrder, Cabinet } from '../core/cabinet';
import { cabPay, cabSteps } from '../core/cabinet';
import { billOf } from '../core/payments';
import { localDay } from '../core/acts';
import { PayGot, PayParts, PaySum } from './PayRows';
import { useNow } from './now';
import { extraSum } from '../core/changes';
import { dfmt, fmt, plural } from '../core/format';
import { unitQty } from '../core/labor';
import { Button, Pill } from './kit';
import { toast, toastOk } from './toast';

export async function sendToMaster(text: string, setFallback: (t: string | null) => void, done: string): Promise<boolean> {
  const nav = navigator as Navigator & { share?: (d: { text: string }) => Promise<void> };
  if (typeof nav.share === 'function') {
    try {
      await nav.share({ text });
      return true;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return false;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    setFallback(null);
    toastOk(done);
    return true;
  } catch (e) {
    void e;
    setFallback(text);
    toast('Текст выделен, скопируйте его и отправьте мастеру');
    return true;
  }
}

const money = (v: number): string => fmt(v, 2) + ' BYN';

const signed = (v: number): string => (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v), 2);

export function orderText(data: EstimateShare, o: CabOrder, url: string): string {
  const p = data.p;
  return 'Согласую изменения № ' + o.n + ' к смете «' + (p.name || 'Без названия') + '»' + (p.address ? ', ' + p.address : '') + ': сумма с изменениями ' + money(o.total) + (o.base !== null ? ' (было ' + money(o.base) + ')' : '') + '. ' + url;
}

export const orderReplyOf = (data: EstimateShare, o: CabOrder) => ({ ref: data.ref ?? '', name: data.p.name, n: o.n, total: o.total, base: o.base, at: Date.now() });

export function CabWaiting({ list, onOpen }: { list: CabOrder[]; onOpen: () => void }) {
  return (
    <div className="cab-wait" role="status">
      <span>Ждут вашего согласования: {list.map(o => 'изменения №\u00a0' + o.n).join(', ')}</span>
      <Button size="sm" variant="tonal" onClick={onOpen}>Посмотреть</Button>
    </div>
  );
}

export function CabSteps({ cab, acts, live = false }: { cab: Cabinet; acts: Acts | undefined; live?: boolean }) {
  const steps = cabSteps(cab.stage, acts, cab.deal);
  return (
    <section className="cab-sec" aria-labelledby="cab-steps-h">
      <h2 id="cab-steps-h">Этапы работ</h2>
      <ol className="cab-steps">
        {steps.map((s, i) => (
          <li key={i} className={'cab-step ' + s.state} aria-current={s.state === 'now' ? 'step' : undefined}>
            <span className="cab-mark" aria-hidden="true">{s.state === 'done' ? '✓' : i + 1}</span>
            <span className="cab-step-t">
              <b>{s.title}</b>
              <span>{s.note}</span>
            </span>
            {s.state === 'now' && <Pill tone="ok">Сейчас</Pill>}
            {s.state === 'done' && <span className="vh">Пройден</span>}
          </li>
        ))}
      </ol>
      <p className="pp-note">{live ? 'Этап отмечает мастер. Новые данные появятся по этой же ссылке.' : 'Этап отмечает мастер. Если что-то изменилось, попросите его отправить новую ссылку.'}</p>
    </section>
  );
}

export function CabChanges({ data, live, onAgree }: { data: EstimateShare; live?: LiveReply; onAgree: (o: CabOrder) => void }) {
  const cab = data.cab;
  if (!cab) return null;
  const okOf = (o: CabOrder) => o.ok ?? live?.orders.get(o.n);
  return (
    <section className="cab-sec" aria-labelledby="cab-chg-h">
      <h2 id="cab-chg-h">Изменения после сметы</h2>
      <ul className="cab-orders">
        {[...cab.orders].reverse().map(o => {
          const n = o.lines.length + o.extras.length;
          return (
            <li key={o.n} className="box cab-order">
              <div className="cab-order-h">
                <h3>Изменения №&nbsp;{o.n} <small>от {dfmt(o.at)}</small></h3>
                {okOf(o) ? <Pill tone="ok">Согласовано {dfmt(okOf(o) as number)}</Pill> : <Pill tone="warn">Ждёт согласования</Pill>}
              </div>
              {n > 0 ? (
                <ul className="cab-items">
                  {o.lines.map((l, i) => <li key={'l' + i}>{l}</li>)}
                  {o.extras.map(e => <li key={e.id}>{e.name || 'Работа'}: {unitQty(e.qty, e.unit)}{e.price !== null ? ', ' + money(extraSum(e)) : ', цена по месту'}</li>)}
                </ul>
              ) : <p className="muted">Пунктов нет, изменилась только сумма.</p>}
              <dl className="cab-sums">
                {o.base !== null && <div><dt>До изменений</dt><dd>{money(o.base)}</dd></div>}
                <div><dt>С изменениями</dt><dd>{money(o.total)}</dd></div>
                {o.base !== null && <div><dt>Разница</dt><dd>{signed(o.total - o.base)} BYN</dd></div>}
              </dl>
              {!okOf(o) && (
                <div className="cab-order-a">
                  <Button variant="primary" disabled={live?.busy} onClick={() => onAgree(o)}>Согласовать изменения № {o.n}</Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="pp-note">Записано {cab.orders.length} {plural(cab.orders.length, ['изменение', 'изменения', 'изменений'])}. {live ? 'Мастер увидит ваше согласование в Ampli и отметит его в проекте.' : 'Согласование не приходит мастеру само: Ampli подготовит сообщение, а вы отправите его в мессенджере.'} Бумажный лист изменений можно подписать на объекте.</p>
    </section>
  );
}

function CabBillBox({ bill }: { bill: CabBill }) {
  const today = localDay(useNow());
  const b = billOf(bill, bill.total);
  return (
    <section className="box wk-prog pay-card cab-bill" aria-labelledby="cab-bill-h">
      <div className="wk-prog-h"><h3 id="cab-bill-h">График и платежи</h3></div>
      <PaySum bill={b} />
      {!bill.firm && bill.total !== null && <p className="muted">Предварительно: суммы посчитаны по смете на {money(bill.total)} и уточнятся после согласования.</p>}
      <PayParts bill={b} today={today} />
      <PayGot got={bill.got} />
    </section>
  );
}

export function CabPay({ cab, total, company, contacts }: { cab: Cabinet; total: number; company: string; contacts: string }) {
  const pay = cabPay(total, cab);
  const wait = pay.total !== pay.agreed;
  const moved = pay.total > 0 && total > 0 && Math.abs(total - pay.total) >= 0.01;
  return (
    <section className="cab-sec" aria-labelledby="cab-pay-h">
      <h2 id="cab-pay-h">Оплата</h2>
      <dl className="tot cab-pay">
        {pay.rows.map(r => (
          <div key={r.label}>
            <dt>{r.label}{r.wait ? <small> · ждёт согласования</small> : null}</dt>
            <dd>{r.label === 'Смета' ? money(r.sum) : signed(r.sum) + ' BYN'}</dd>
          </div>
        ))}
        <div className="tot-all"><dt>Итого</dt><dd>{pay.total > 0 ? money(pay.total) : 'цены не заданы'}</dd></div>
      </dl>
      {wait && <p className="pp-note">Согласовано {money(pay.agreed)}. Остальное войдёт в оплату после согласования изменений.</p>}
      {moved && <p className="pp-note">В разделе «Смета» сейчас {money(total)}. Оплата считается по согласованной сумме, разницу уточните у мастера.</p>}
      {cab.bill && <CabBillBox bill={cab.bill} />}
      <div className="box cab-reqs">
        <h3>Реквизиты для оплаты</h3>
        {cab.pay.some(s => s.startsWith('р/с')) ? (
          <>
            {(cab.payee || company) && <p><b>{cab.payee || company}</b></p>}
            {cab.pay.map(s => <p key={s} className="cab-req">{s}</p>)}
          </>
        ) : (
          <p className="muted">Мастер не указал банковские реквизиты. Как оплатить, уточните у мастера{contacts ? ': ' + contacts : ''}.</p>
        )}
      </div>
      <p className="pp-note">{cab.bill ? 'Это учёт договорённостей с мастером, а не кассовый документ. ' : 'Порядок и сроки оплаты по договору с мастером. '}Сумма в смете предварительная, точный расход материалов уточняется по месту.</p>
    </section>
  );
}
