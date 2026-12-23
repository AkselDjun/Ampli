import { useState } from 'react';
import type { Choice, Compare, CompareRow } from '../core/priceask';
import { buyText, pickPrices } from '../core/priceask';
import { dfmt, fmt, plural } from '../core/format';
import { Button, DataTable, cx } from './kit';
import { SecTitle } from './fields';
import { toast, toastOk } from './toast';

const money = (x: number): string => fmt(x, 2) + ' BYN';

function Cell({ row, i, shop }: { row: CompareRow; i: number; shop: string }) {
  const c = row.cells[i];
  const best = row.best === i && row.cells.length > 1;
  const priced = !!c?.price && c.stock !== 'none';
  return (
    <td className={cx('num c-m', best && 'ask-best')} data-k={shop + ':'}>
      {priced ? fmt(c.price ?? 0, 2) : c?.stock === 'none' ? 'нет' : '—'}
      {best && <span className="sr">, самая низкая цена</span>}
      {priced && c.stock === 'order' && <span className="dt-note">под заказ</span>}
      {c?.note && <span className="dt-note">{c.note}</span>}
    </td>
  );
}

export function AskCompare({ c, onTake }: { c: Compare; onTake: (prices: Record<string, number>) => void }) {
  const [by, setBy] = useState<Choice>('best');
  const many = c.shops.length > 1;
  const choice: Choice = many && (by === 'best' || by < c.shops.length) ? by : 0;
  const names = c.shops.map(s => s.ask.shop);
  const orders = c.shops.map((s, i) => ({ shop: s.ask.shop, text: buyText(c, i, choice) })).filter(x => x.text);
  const taken = pickPrices(c, choice);
  const options: { id: Choice; name: string; priced: number; total: number; sub: string }[] = [
    ...(many ? [{ id: 'best' as const, name: 'Самые низкие цены', priced: c.best.priced, total: c.best.total, sub: 'каждая позиция там, где дешевле' }] : []),
    ...c.shops.map((s, i) => ({ id: i, name: s.ask.shop, priced: s.priced, total: s.total, sub: many && c.common ? 'по ' + c.common + ' ' + plural(c.common, ['общей позиции', 'общим позициям', 'общим позициям']) + ' ' + money(s.common) : 'ответ от ' + dfmt(s.ask.quote?.at ?? 0) }))
  ];
  const copy = async (text: string, shop: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toastOk('Заказ для «' + shop + '» скопирован');
    } catch (e) {
      void e;
      toast(text);
    }
  };
  return (
    <section className="ask-cmp" aria-label="Сравнение цен">
      <SecTitle tip="Сумма считается по позициям, на которые магазин дал цену и у которых в спецификации есть количество. Позиции «Нет» в сумму не входят. Чтобы сравнить магазины честно, смотрите на сумму по общим позициям: по ним цены дали все." tipLabel="Как считается сравнение">{many ? 'Сравнение цен' : 'Цены магазина'}</SecTitle>
      <div className="ask-opts" role="radiogroup" aria-label="Чьи цены взять">
        {options.map(o => (
          <label key={o.id} className={cx('ask-opt', choice === o.id && 'on')}>
            <input type="radio" name="ask-by" checked={choice === o.id} onChange={() => setBy(o.id)} />
            <span className="ask-o-n"><b>{o.name}</b><small>{o.sub}</small></span>
            <span className="ask-o-s"><b className="mono">{money(o.total)}</b><small>{o.priced} из {c.rows.length} {plural(c.rows.length, ['позиции', 'позиций', 'позиций'])}</small></span>
          </label>
        ))}
      </div>
      <div className="data-row">
        <Button variant="primary" disabled={!Object.keys(taken).length} onClick={() => onTake(taken)}>Подставить цены в смету</Button>
        {orders.map(o => <Button key={o.shop + o.text.length} variant="tonal" onClick={() => void copy(o.text, o.shop)}>Скопировать заказ: {o.shop}</Button>)}
      </div>
      <DataTable label="Цены магазинов" className="ask-tab" head={<><th>Позиция</th><th className="num">Количество</th>{names.map((n, i) => <th key={i} className="num">{n}, BYN</th>)}</>}>
        {c.rows.map(r => (
          <tr key={r.item.name}>
            <td className="c-t">{r.item.name}</td>
            <td className="num c-v">{r.item.qty}</td>
            {names.map((n, i) => <Cell key={i} row={r} i={i} shop={n} />)}
          </tr>
        ))}
      </DataTable>
    </section>
  );
}
