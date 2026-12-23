import { useId, useState } from 'react';
import type { SpecItem } from '../core/types';
import { ASK_NOTE_MAX, ASK_SHOP_MAX, askItems } from '../core/priceask';
import { plural } from '../core/format';
import { Sheet } from './common';
import { Button, Field } from './kit';

export interface AskFields {
  shop: string;
  note: string;
  skip: string[];
}

export function AskForm({ spec, start, shops, edit, busy, onSave, onClose }: { spec: SpecItem[]; start: AskFields; shops: string[]; edit: boolean; busy: boolean; onSave: (f: AskFields) => void; onClose: () => void }) {
  const id = useId();
  const [shop, setShop] = useState(start.shop);
  const [note, setNote] = useState(start.note);
  const [skip, setSkip] = useState(() => new Set(start.skip));
  const [tried, setTried] = useState(false);
  const items = askItems(spec);
  const taken = items.filter(x => !skip.has(x.name)).length;
  const noShop = tried && !shop.trim();
  const noItems = tried && !taken;
  const flip = (name: string) => setSkip(was => {
    const next = new Set(was);
    if (!next.delete(name)) next.add(name);
    return next;
  });
  const save = () => {
    setTried(true);
    if (!shop.trim()) {
      document.getElementById(id + 's')?.focus();
      return;
    }
    if (!taken) return;
    onSave({ shop: shop.trim(), note: note.trim(), skip: items.filter(x => skip.has(x.name)).map(x => x.name) });
  };
  return (
    <Sheet open onClose={onClose} kind="dialog" title={edit ? 'Изменить заявку' : 'Новая заявка'} footer={(
      <>
        <Button variant="quiet" onClick={onClose}>Отмена</Button>
        <Button variant="primary" disabled={busy} onClick={save}>{busy ? 'Сохраняем…' : edit ? 'Обновить заявку' : 'Создать заявку'}</Button>
      </>
    )}>
      <div className="ask-form">
        <Field id={id + 's'} label="Магазин">
          <input id={id + 's'} type="text" autoComplete="off" list={id + 'l'} maxLength={ASK_SHOP_MAX} placeholder="Название магазина или имя менеджера" value={shop} aria-invalid={noShop || undefined} aria-describedby={noShop ? id + 'se' : undefined} onChange={e => setShop(e.target.value)} />
          <datalist id={id + 'l'}>{shops.map(x => <option key={x} value={x} />)}</datalist>
          {noShop && <small className="f-err" id={id + 'se'} role="alert">Впишите, кому отправляете заявку</small>}
        </Field>
        <Field id={id + 'n'} label="Комментарий для магазина">
          <textarea id={id + 'n'} rows={2} maxLength={ASK_NOTE_MAX} placeholder="Например: заберу в пятницу, можно аналоги" value={note} onChange={e => setNote(e.target.value)} />
        </Field>
        <details className="ask-pick">
          <summary>В заявке {taken} из {items.length} {plural(items.length, ['позиции', 'позиций', 'позиций'])}</summary>
          <ul>
            {items.map(x => (
              <li key={x.name}>
                <label>
                  <input type="checkbox" checked={!skip.has(x.name)} onChange={() => flip(x.name)} />
                  <span>{x.name}</span>
                  <span className="mono">{x.qty}</span>
                </label>
              </li>
            ))}
          </ul>
        </details>
        {noItems && <small className="f-err" role="alert">Оставьте в заявке хотя бы одну позицию</small>}
        <p className="muted">Магазин увидит список, город, комментарий и ваши контакты. Адреса объекта, имени заказчика и сметы в заявке нет.</p>
      </div>
    </Sheet>
  );
}
