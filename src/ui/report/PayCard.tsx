import { useId, useState } from 'react';
import type { Project } from '../../core/types';
import type { Pay, PayPart, Payment } from '../../core/paydata';
import type { Action } from '../../store/reducer';
import { PART_MAX, PART_NAME_MAX, PAYMENT_MAX, PAY_NOTE_MAX } from '../../core/paydata';
import { addPart, addPayment, billOf, defaultPay, dropPart, dropPayment, nextDue, restToLast, setPart } from '../../core/payments';
import type { Bill } from '../../core/payments';
import { payBase } from '../../core/cabinet';
import { localDay } from '../../core/acts';
import { fmt, pn, round2 } from '../../core/format';
import { DATE_MAX, DATE_MIN, dateErr, isNumText, rangeErr } from '../../core/limits';
import type { FieldErr } from '../../core/limits';
import { DoneFoot, Err, Seg, Sheet, Tip, errAttrs } from '../common';
import { Button, Field, IconButton, MoneyInput, Pill } from '../kit';
import { IconTrash } from '../Icons';
import { PayGot, PayParts, PaySum, byn, partName, pct } from '../PayRows';
import { keepFocus } from '../keepFocus';
import { useNow } from '../now';
import { toastBack, toastOk } from '../toast';

const EMPTY: Pay = { plan: [], got: [] };
const SHARE = { min: 0, pos: true, low: 'уменьшите долю другой части или удалите эту', max: 100, u: '%', why: 'это доля от суммы сметы' };
const SUM = { min: 0, pos: true, max: 10_000_000, u: 'BYN', why: 'проверьте сумму' };

const bare = (t: string): string => t.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');

function PartRow({ x, i, bill, set, drop }: { x: PayPart; i: number; bill: Bill; set: (v: { name?: string; share?: number; due?: string }) => void; drop: () => void }) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const row = bill.rows[i];
  const name = partName(x.name, i);
  const paid = x.fix !== undefined;
  const e: FieldErr | null = text === null ? (paid || x.share > 0 ? null : rangeErr('0', SHARE)) : text.trim() ? rangeErr(bare(text), SHARE) : { msg: 'Впишите долю', hard: false };
  const de = dateErr(day ?? x.due);
  return (
    <li>
      <Field id={id + 'n'} label="Название"><input id={id + 'n'} type="text" autoComplete="off" maxLength={PART_NAME_MAX} placeholder={name} value={x.name} onChange={ev => set({ name: ev.target.value })} /></Field>
      <Field id={id + 's'} label="Доля, %">
        <input id={id + 's'} type="text" inputMode="decimal" autoComplete="off" disabled={paid} {...errAttrs(e, id + 'se')} value={text ?? pct(x.share)} onChange={ev => {
          const t = ev.target.value;
          setText(t);
          if (t.trim() && isNumText(bare(t)) && !rangeErr(bare(t), SHARE)) set({ share: pn(bare(t), 0) });
        }} onBlur={() => { if (!e) setText(null); }} />
        <Err e={e} id={id + 'se'} />
      </Field>
      <Field id={id + 'd'} label="Оплатить до">
        <input id={id + 'd'} type="date" min={DATE_MIN} max={DATE_MAX} {...errAttrs(de, id + 'de')} value={day ?? x.due ?? ''} onChange={ev => {
          const t = ev.target.value;
          setDay(t);
          if (!dateErr(t)) set({ due: t });
        }} onBlur={() => { if (!de) setDay(null); }} />
        <Err e={de} id={id + 'de'} />
      </Field>
      <IconButton label={'Удалить часть: ' + name} disabled={paid} onClick={drop}><IconTrash /></IconButton>
      <span className="pay-row-n">{row.sum === null ? 'Сумма появится, когда в смете будут цены' : byn(row.sum)}{paid ? ', оплачено: доля и сумма больше не меняются' : ''}</span>
    </li>
  );
}

function Gap({ bill, onLast }: { bill: Bill; onLast?: () => void }) {
  if (!bill.rows.length) return null;
  if (bill.share !== 100) return (
    <div className="pay-gap" role="status">
      <span>Части дают {pct(bill.share)} %, {bill.share < 100 ? 'не хватает ' : 'это больше на '}{pct(round2(Math.abs(100 - bill.share)))} %{bill.gap ? ' (' + byn(Math.abs(bill.gap)) + ')' : ''}</span>
      {onLast && <Button size="sm" variant="tonal" onClick={onLast}>{bill.share < 100 ? 'Добавить к последней' : 'Убавить у последней'}</Button>}
    </div>
  );
  if (bill.gap > 0) return <div className="pay-gap" role="status"><span>Все части оплачены, но сумма выросла на {byn(bill.gap)}</span></div>;
  return null;
}

function PlanSheet({ p, total, open, seed, onSeeded, onClose, dispatch }: { onSeeded: () => void; p: Project; total: number | null; open: boolean; seed: PayPart[] | null; onClose: () => void; dispatch: (x: Action) => void }) {
  const kept = p.pay ?? EMPTY;
  const fresh = open && seed && !kept.plan.length ? { ...kept, plan: seed } : null;
  const pay = fresh ?? kept;
  const bill = billOf(pay, total);
  const put = (next: Pay) => {
    dispatch({ t: 'pay', pay: next });
    onSeeded();
  };
  const last = pay.plan.filter(x => x.fix === undefined).pop();
  const canLast = !!last && last.share + 100 - bill.share >= 0;
  const drop = (x: PayPart, i: number) => {
    if (fresh) put(fresh);
    dispatch({ t: 'payDel', pay: dropPart(pay, x.id, total) });
    toastBack('Часть удалена: ' + partName(x.name, i), () => dispatch({ t: 'bringBack' }));
    keepFocus('.pay-add');
  };
  return (
    <Sheet open={open} onClose={onClose} title="График оплаты" kind="dialog" footer={fresh ? <><Button onClick={onClose}>Отмена</Button><Button variant="primary" onClick={() => { put(fresh); onClose(); }}>Сохранить график</Button></> : <DoneFoot onDone={onClose} />}>
      <div className="pay-edit">
        <p className="muted">{total === null ? 'В смете нет цен, поэтому видны только доли.' : 'Доли считаются от ' + byn(total) + '.'} Срок можно не указывать.</p>
        <ol>{pay.plan.map((x, i) => <PartRow key={x.id} x={x} i={i} bill={bill} set={v => put(setPart(pay, x.id, v, total))} drop={() => drop(x, i)} />)}</ol>
        <Gap bill={bill} onLast={canLast ? () => { put(restToLast(pay, total)); keepFocus('.pay-add'); } : undefined} />
        <div className="pay-acts">
          <Button className="pay-add" size="sm" disabled={pay.plan.length >= PART_MAX} onClick={() => put(addPart(pay, total))}>Добавить часть</Button>
          {pay.plan.length >= PART_MAX && <span className="muted">Не больше {PART_MAX} частей</span>}
        </div>
      </div>
    </Sheet>
  );
}

function GotForm({ pay, bill, today, id, onSave }: { pay: Pay; bill: Bill; today: string; id: string; onSave: (x: { at: string; sum: number; back: boolean; note: string }) => void }) {
  const next = nextDue(bill);
  const [back, setBack] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [at, setAt] = useState(today);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const shown = text ?? (back || next === null ? '' : pct(next));
  const sum = pn(bare(shown), NaN);
  const over: FieldErr | null = back && sum > bill.got ? { msg: 'Вернуть можно не больше полученного: ' + byn(Math.max(0, bill.got)), hard: true } : null;
  const none: FieldErr | null = tried && !shown.trim() ? { msg: 'Впишите сумму', hard: true } : null;
  const e = rangeErr(bare(shown), SUM) ?? over ?? none;
  const de: FieldErr | null = !at ? { msg: 'Укажите дату', hard: true } : dateErr(at) ?? (at > today ? { msg: 'Дата позже сегодняшней: запишите платёж, когда получите деньги', hard: true } : null);
  const submit = () => {
    setTried(true);
    if (e || de || !shown.trim()) {
      document.getElementById(id + (de && !e && shown.trim() ? 'd' : 's'))?.focus();
      return;
    }
    onSave({ at, sum, back, note });
  };
  return (
    <form id={id} className="pay-form" noValidate onSubmit={ev => { ev.preventDefault(); submit(); }}>
      {pay.got.length > 0 && <Seg name={id + 'k'} label="Вид записи" value={back ? 'back' : 'in'} items={[['in', 'Получено'], ['back', 'Возврат']]} onChange={v => { setBack(v === 'back'); setText(null); setTried(false); }} />}
      <Field id={id + 's'} label="Сумма"><MoneyInput id={id + 's'} autoComplete="off" {...errAttrs(e, id + 'se')} value={shown} onChange={ev => setText(ev.target.value)} /><Err e={e} id={id + 'se'} /></Field>
      <Field id={id + 'd'} label="Дата"><input id={id + 'd'} type="date" min={DATE_MIN} max={today} {...errAttrs(de, id + 'de')} value={at} onChange={ev => setAt(ev.target.value)} /><Err e={de} id={id + 'de'} /></Field>
      <Field id={id + 'n'} label="Примечание" wide hint="Видите только вы"><input id={id + 'n'} type="text" autoComplete="off" maxLength={PAY_NOTE_MAX} value={note} onChange={ev => setNote(ev.target.value)} /></Field>
    </form>
  );
}

export const payValue = (p: Project, est: number): string => {
  if (!p.pay) return 'нет графика';
  const b = billOf(p.pay, payBase(p, est).total);
  return b.left === null ? 'получено ' + fmt(b.got, 2) : b.over > 0 ? 'переплата' : b.left ? 'осталось ' + fmt(b.left, 2) : 'оплачено';
};

export function PayCard({ p, est, dispatch }: { p: Project; est: number; dispatch: (x: Action) => void }) {
  const id = useId();
  const today = localDay(useNow());
  const [sheet, setSheet] = useState<'plan' | 'got' | null>(null);
  const [seed, setSeed] = useState<PayPart[] | null>(null);
  const pay = p.pay ?? EMPTY;
  const { total, firm } = payBase(p, est);
  const bill = billOf(pay, total);
  const late = bill.rows.some(r => r.state !== 'paid' && r.due && r.due < today);
  const full = pay.got.length >= PAYMENT_MAX;
  const close = () => setSheet(null);
  const plan = () => {
    setSeed(pay.plan.length ? null : defaultPay().plan);
    setSheet('plan');
  };
  const save = (x: { at: string; sum: number; back: boolean; note: string }) => {
    const next = addPayment(pay, x, total);
    const b = billOf(next, total);
    dispatch({ t: 'pay', pay: next });
    close();
    toastOk((x.back ? 'Возврат записан' : 'Платёж записан') + (b.over > 0 ? '. Переплата ' + byn(b.over) : b.left ? '. Осталось ' + byn(b.left) : b.left === 0 ? '. Всё оплачено' : ''));
  };
  const drop = (x: Payment) => {
    dispatch({ t: 'payDel', pay: dropPayment(pay, x.id, total) });
    toastBack((x.back ? 'Возврат удалён: ' : 'Платёж удалён: ') + byn(x.sum), () => dispatch({ t: 'bringBack' }));
    keepFocus('.pay-new');
  };
  return (
    <section className="box wk-prog pay-card" aria-labelledby={id + 'h'}>
      <div className="wk-prog-h">
        <h3 id={id + 'h'}>Оплата<Tip label="Об оплате">Учёт договорённостей с заказчиком: что и когда он платит и сколько уже отдал. Чеки и квитанции Ampli не выдаёт. График и платежи без примечаний видны заказчику по ссылке на смету.</Tip></h3>
        {late && <Pill tone="warn">Просрочено</Pill>}
      </div>
      {p.pay ? (
        <>
          <PaySum bill={bill} />
          {!firm && total !== null && <p className="muted">Предварительно: смета ещё не согласована.</p>}
          {total === null && <p className="muted">В смете нет цен, поэтому остаток не считается.</p>}
          <PayParts bill={bill} today={today} />
          <Gap bill={bill} />
          <PayGot got={pay.got} act={x => <IconButton label={'Удалить: ' + (x.back ? 'возврат ' : 'платёж ') + byn(x.sum)} onClick={() => drop(x)}><IconTrash /></IconButton>} />
        </>
      ) : <p className="muted">Разделите сумму на части и отмечайте, что уже получили. Остаток увидите вы и заказчик.</p>}
      {full && <p className="muted">Записано {PAYMENT_MAX} платежей, это предел.</p>}
      <div className="pay-acts">
        <Button className="pay-new" size="sm" variant={pay.plan.length ? 'tonal' : 'default'} disabled={full} onClick={() => setSheet('got')}>Записать платёж</Button>
        <Button size="sm" variant={pay.plan.length ? 'default' : 'tonal'} onClick={plan}>{pay.plan.length ? 'Изменить график' : 'Составить график'}</Button>
      </div>
      <p className="muted">Это учёт договорённостей, а не кассовый документ.</p>
      <PlanSheet p={p} total={total} seed={seed} onSeeded={() => setSeed(null)} open={sheet === 'plan'} onClose={close} dispatch={dispatch} />
      <Sheet open={sheet === 'got'} onClose={close} title="Записать платёж" kind="dialog" footer={<><Button onClick={close}>Отмена</Button><Button variant="primary" type="submit" form={id + 'f'}>Записать</Button></>}>
        {sheet === 'got' && <GotForm id={id + 'f'} pay={pay} bill={bill} today={today} onSave={save} />}
      </Sheet>
    </section>
  );
}
