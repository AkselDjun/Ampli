import { useEffect, useRef, useState } from 'react';
import type { PlanRoom } from '../core/plan';
import { PLAN_ROOMS_MAX } from '../core/plan';
import { ROOM_CHOICES } from '../core/roomkinds';
import { TEXT_MAX } from '../core/limits';
import { fmt } from '../core/format';
import { IconPlus, IconTrash } from './Icons';
import { IconButton } from './kit';
import { toastBack } from './toast';

const OWN = '+';
const QUICK = 8;
const FROM: Record<NonNullable<PlanRoom['from']>, string> = {
  photo: 'по подписи',
  area: 'угадано по площади',
  text: 'по описанию',
  added: 'на планировке не найдено'
};

export interface PlanRow extends PlanRoom {
  id: string;
  own?: boolean;
}

const baseOf = (name: string): string => name.replace(/\s+\d+$/, '');

function Row({ r, i, onChange, onRemove }: { r: PlanRow; i: number; onChange: (r: PlanRow) => void; onRemove: () => void }) {
  const base = baseOf(r.name);
  const own = r.own || !ROOM_CHOICES.includes(base);
  const field = useRef<HTMLInputElement>(null);
  const focus = useRef(false);
  useEffect(() => {
    if (!own || !focus.current) return;
    focus.current = false;
    field.current?.focus();
  }, [own]);
  const about = [r.area !== undefined ? fmt(r.area, 1) + ' м²' : '', r.from ? FROM[r.from] : ''].filter(Boolean);
  const label = 'Помещение ' + (i + 1);
  return (
    <li className={'plan-room' + (r.from === 'area' || r.from === 'added' ? ' check' : '')}>
      <span className="plan-room-n" aria-hidden="true">{i + 1}</span>
      <span className="plan-room-t">
        {own ? (
          <input ref={field} type="text" aria-label={label + ', название'} placeholder="Например, серверная" maxLength={TEXT_MAX.room} value={r.name} onChange={e => onChange({ ...r, name: e.target.value, own: true, from: undefined })} />
        ) : (
          <select
            aria-label={label}
            value={base}
            onChange={e => {
              const v = e.target.value;
              focus.current = v === OWN;
              onChange(v === OWN ? { ...r, name: '', own: true, from: undefined } : { ...r, name: v, from: undefined });
            }}
          >
            {ROOM_CHOICES.map(c => <option key={c} value={c}>{c}</option>)}
            <option value={OWN}>Своё название…</option>
          </select>
        )}
        {about.length > 0 && <small>{about.join(' · ')}</small>}
      </span>
      <IconButton label={'Удалить помещение ' + (i + 1) + ': ' + (r.name || 'без названия')} tip="Удалить помещение" onClick={onRemove}><IconTrash /></IconButton>
    </li>
  );
}

export function PlanRooms({ rows, onRows, onBack, newId }: { rows: PlanRow[]; onRows: (rows: PlanRow[]) => void; onBack: (row: PlanRow, at: number) => void; newId: () => string }) {
  const [all, setAll] = useState(false);
  const full = rows.length >= PLAN_ROOMS_MAX;
  const box = useRef<HTMLDivElement>(null);
  const add = (name: string, own = false) => onRows([...rows, { id: newId(), name, ...(own ? { own } : {}) }]);
  const remove = (id: string) => {
    const at = rows.findIndex(x => x.id === id);
    const row = rows[at];
    onRows(rows.filter(x => x.id !== id));
    if (row) toastBack('Помещение удалено', () => onBack(row, at));
    box.current?.focus();
  };
  return (
    <div className="plan-rooms-box" ref={box} tabIndex={-1}>
      {rows.length > 0 && (
        <ol className="plan-rooms" aria-label="Помещения">
          {rows.map((r, i) => <Row key={r.id} r={r} i={i} onChange={x => onRows(rows.map(y => (y.id === r.id ? x : y)))} onRemove={() => remove(r.id)} />)}
        </ol>
      )}
      {full ? <p className="muted plan-skip">Больше {PLAN_ROOMS_MAX} помещений в черновик не входит</p> : (
        <div className="chips room-add" role="group" aria-label="Добавить помещение">
          {ROOM_CHOICES.slice(0, all ? undefined : QUICK).map(c => <button key={c} type="button" className="chip" onClick={() => add(c)}><IconPlus />{c}</button>)}
          <button type="button" className="chip" onClick={() => add('', true)}><IconPlus />Своё</button>
          <button type="button" className="chip" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Свернуть' : 'Ещё ' + (ROOM_CHOICES.length - QUICK)}</button>
        </div>
      )}
    </div>
  );
}
