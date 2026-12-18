import { useId, useState } from 'react';
import type { Calc, Project } from '../core/types';
import { fmt, fs } from '../core/format';
import { WALLS, laborEstimate } from '../core/labor';
import { projectTotals } from '../core/totals';
import type { ProjectTotals } from '../core/totals';
import { isWalls, wallOf } from '../core/walls';
import { FieldLabel } from './fields';
import type { Action } from '../store/reducer';
import { useLib } from '../store/LibContext';
import { Err, Tip, errAttrs } from './common';
import { fieldErr } from '../core/limits';
import { DataTable, MoneyInput } from './kit';
import { dropSet, workOpt } from '../core/deal';
import type { PriceBook } from '../core/refprices';

export function OptMark({ name, p, dispatch }: { name: string; p: Project; dispatch: (x: Action) => void }) {
  const on = !!p.opt?.includes(name);
  const out = dropSet(p.deal).has(name);
  return (
    <span className="opt-m">
      <button type="button" className={'opt-chip' + (on ? ' on' : '')} aria-pressed={on} aria-label={'По выбору клиента: ' + name} onClick={() => dispatch({ t: 'opt', name, on: !on })}>
        {on ? '✓ ' : '+ '}по выбору клиента
      </button>
      {out && <b className="opt-out">Клиент убрал</b>}
    </span>
  );
}

function QtyInput({ id, label, auto, value, onChange }: { id: string; label: string; auto: string; value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? value;
  const e = fieldErr('qty', shown);
  return (
    <>
      <input className="price-in" type="text" inputMode="decimal" aria-label={label} placeholder={auto} {...errAttrs(e, id)} value={shown} onChange={ev => { setText(ev.target.value); onChange(ev.target.value); }} onBlur={() => setText(null)} />
      <Err e={e} id={id} />
    </>
  );
}

export function LaborTable({ p, a, dispatch, book }: { p: Project; a: Calc; dispatch: (x: Action) => void; book: PriceBook }) {
  const { lib, dispatch: libDispatch } = useLib();
  const le = laborEstimate(a, p.work, book.labor, dropSet(p.deal));
  const wid = useId();
  return (
    <>
      <div className="sec-row">
        <h3 className="sec-t">Работы<Tip>Количество подставляется из проекта, его можно изменить. Ваши расценки сохраняются на этом устройстве и подставляются во все проекты.</Tip></h3>
      </div>
      <div className="f lb-walls">
        <FieldLabel id={wid} label="Стены" tipLabel="О стенах" tip={'Расценки штробы, распаечных коробок, розеток и выключателей указаны для кирпича и умножаются на коэффициент стен: ' + WALLS.map(w => w.name.toLowerCase() + ' ×' + fs(w.k)).join(', ') + '. Коэффициенты приняты по практике.'} />
        <select aria-labelledby={wid} value={a.c.walls} onChange={e => { if (isWalls(e.target.value)) dispatch({ t: 'cfg', field: 'walls', value: e.target.value }); }}>
          {WALLS.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
      </div>
      <DataTable label="Работы" className="labor" head={<><th>Работа</th><th className="num">Количество</th><th className="num">Цена</th><th className="num">Сумма, BYN</th></>}>
        {le.rows.filter(r => r.manual || (r.def.key === 'floor' ? !!a.floor : r.def.key === 'weak' || r.def.key === 'weakCable' ? !!a.weak : true)).map(r => (
          <tr key={r.def.key} className={r.qty > 0 ? '' : 'idle'}>
            <td className="c-t">{r.def.name}<small className="dt-note">{r.def.hint}{r.k !== 1 && r.qty > 0 ? ' · ' + wallOf(a.c.walls).name.toLowerCase() + ' ×' + fs(r.k) : ''}</small>{(r.auto > 0 || r.manual) && <OptMark name={workOpt(r.def.key)} p={p} dispatch={dispatch} />}</td>
            <td className="num c-m">
              <span className="lb-q">
                <QtyInput id={'e-lq-' + r.def.key} label={'Количество: ' + r.def.name} auto={String(r.auto)} value={r.manual ? String(r.qty) : ''} onChange={v => dispatch({ t: 'workQty', key: r.def.key, value: v })} />
                <span className="lb-u">{r.def.unit}</span>
              </span>
            </td>
            <td className="num c-v">
              <MoneyInput aria-label={'Цена: ' + r.def.name} {...errAttrs(fieldErr('rate', lib.labor[r.def.key]), 'e-lb-' + r.def.key)} value={lib.labor[r.def.key] ?? ''} placeholder={book.on && book.refLabor[r.def.key] !== undefined ? String(book.refLabor[r.def.key]).replace('.', ',') : undefined} onChange={e => libDispatch({ t: 'labor', key: r.def.key, value: e.target.value })} />
              <Err e={fieldErr('rate', lib.labor[r.def.key])} id={'e-lb-' + r.def.key} />
            </td>
            <td className={'num c-m lb-sum' + (r.sum === null ? ' dt-nil' : '')} data-k="Сумма">{r.sum === null ? '—' : fmt(r.sum, 2)}</td>
          </tr>
        ))}
      </DataTable>
    </>
  );
}

export function totals(a: Calc, p: Project, prices: Record<string, number>, labor: Parameters<typeof laborEstimate>[2]): ProjectTotals {
  return projectTotals(a, p, prices, labor);
}

const money = (v: number): string => (v > 0 ? fmt(v, 2) + ' BYN' : '—');

export function Totals({ materials, works, total }: { materials: number; works: number; total: number }) {
  return (
    <dl className="tot">
      <div><dt>Материалы</dt><dd className="mono">{money(materials)}</dd></div>
      <div><dt>Работы</dt><dd className="mono">{money(works)}</dd></div>
      <div className="tot-all"><dt>Итого</dt><dd className={total > 0 ? 'mono' : 'tot-none'}>{total > 0 ? money(total) : 'цены не заданы'}</dd></div>
    </dl>
  );
}
