import { useState } from 'react';
import type { Action } from '../../store/reducer';
import type { Extra } from '../../core/changes';
import { extraSum, newExtra } from '../../core/changes';
import { fmt } from '../../core/format';
import { fieldErr, isNumText } from '../../core/limits';
import { Err, errAttrs } from '../common';
import { Button, DataTable, IconButton, MoneyInput } from '../kit';
import { IconPlus, IconTrash } from '../Icons';
import { toastBack } from '../toast';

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

export function ExtrasTable({ extras, dispatch }: { extras: readonly Extra[]; dispatch: (x: Action) => void }) {
  return (
    <>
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
              <td className="c-a"><IconButton label={'Удалить: ' + (e.name || 'работа ' + (i + 1))} onClick={() => { dispatch({ t: 'extraDel', id: e.id }); toastBack('Работа удалена: ' + (e.name || 'без названия'), () => dispatch({ t: 'bringBack' })); }}><IconTrash /></IconButton></td>
            </tr>
          ))}
        </DataTable>
      )}
      <Button size="sm" variant="quiet" onClick={() => dispatch({ t: 'extraAdd', items: [newExtra()] })}><IconPlus />Работа</Button>
    </>
  );
}
