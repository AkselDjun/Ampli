import { useId, useState } from 'react';
import type { GapKind, PlanGap, PlanLevel, PlanRoom } from '../../core/planpoints';
import { PLAN_GRID, PLAN_T_MAX } from '../../core/planpoints';
import type { Bound } from '../../core/limits';
import { unitMm } from '../../core/floorplan';
import { GAP_MAX, GAP_MIN, GAP_NAME, ROOM_MIN, boxOf, isRect, roomArea, roomGaps, roomsArea } from '../../core/roomplan';
import { ROOM_CHOICES } from '../../core/roomkinds';
import { NB, fmt } from '../../core/format';
import { ChoiceField } from '../fields';
import { Button, Field } from '../kit';
import { NumField } from './PlanSide';

const M = 1000;
const sideBound = (mm: number): Bound => ({ min: ROOM_MIN / M, max: Math.ceil(mm / 10 - 1e-6) / 100, u: 'м', low: 'размер нужен в метрах', why: 'дальше край плана' });
const GAP: Bound = { min: GAP_MIN / M, max: GAP_MAX / M, u: 'м', low: 'ширина нужна в метрах', why: 'ширина нужна в метрах' };

const inM = (mm: number): string => fmt(mm / M, 2);
export const areaText = (m2: number): string => fmt(m2, 1) + NB + 'м²';

const gapsText = (gaps: PlanGap[], mm: number): string => gaps.map(g => GAP_NAME[g.k].toLowerCase() + ' ' + inM(g.w * mm) + NB + 'м').join(', ');

export function RoomBox({ r, lv, zones, joining, onName, onSize, onJoin, onDrop, onDone }: {
  r: PlanRoom;
  lv: PlanLevel;
  zones: string[];
  joining: boolean;
  onName: (v: string) => void;
  onSize: (w: number | null, h: number | null, from: PlanLevel) => void;
  onJoin: () => void;
  onDrop: () => void;
  onDone: () => void;
}) {
  const id = useId();
  const mm = unitMm(lv);
  const [l, t, right, b] = boxOf(r.at);
  const gaps = roomGaps(lv, r);
  const [was, setWas] = useState<PlanLevel | null>(null);
  const from = was ?? lv;
  return (
    <section className="fp-sec fp-sel" aria-label="Выбранное помещение">
      <h3><span className="fp-ln">{r.name || 'Без названия'}</span>{mm > 0 && <span className="sec-n" aria-live="polite">{areaText(roomArea(r.at, mm))}</span>}</h3>
      <Field id={id + 'n'} label="Название">
        <input id={id + 'n'} list={id + 'l'} maxLength={PLAN_T_MAX} value={r.name} onFocus={e => e.target.select()} onChange={e => onName(e.target.value)} />
      </Field>
      <datalist id={id + 'l'}>{[...new Set([...zones, ...ROOM_CHOICES])].map(n => <option key={n} value={n} />)}</datalist>
      {mm > 0 && isRect(r.at) && (
        <div className="fp-two" onFocus={() => setWas(lv)} onBlur={() => setWas(null)}>
          <NumField label="Ширина, м" start={inM((right - l) * mm)} bound={sideBound((PLAN_GRID - l) * mm)} need onValue={v => { if (v) onSize((v * M) / mm, null, from); }} />
          <NumField label="Длина, м" start={inM((b - t) * mm)} bound={sideBound((PLAN_GRID * lv.ratio - t) * mm)} need onValue={v => { if (v) onSize(null, (v * M) / mm, from); }} />
        </div>
      )}
      <p className="fp-note">{gaps.length ? 'Проёмы: ' + gapsText(gaps, mm) + '.' : 'Дверей и окон пока нет: выберите «Дверь» или «Окно» и нажмите на стену.'}</p>
      <div className="fp-acts">
        <Button size="sm" aria-pressed={joining} onClick={onJoin}>{joining ? 'Не добавлять часть' : 'Добавить часть'}</Button>
        <Button size="sm" variant="danger" onClick={onDrop}>Удалить помещение</Button>
        <Button size="sm" variant="ghost" onClick={onDone}>Готово</Button>
      </div>
    </section>
  );
}

export function GapBox({ g, mm, onSet, onDrop, onDone }: { g: PlanGap; mm: number; onSet: (v: { k?: GapKind; w?: number }) => void; onDrop: () => void; onDone: () => void }) {
  return (
    <section className="fp-sec fp-sel" aria-label="Выбранный проём">
      <h3>{GAP_NAME[g.k]}</h3>
      <ChoiceField<GapKind> name={'gap-' + g.id} label="Что здесь" value={g.k} items={[['door', GAP_NAME.door], ['win', GAP_NAME.win]]} onChange={k => onSet({ k })} />
      <NumField key={g.id} label="Ширина, м" start={inM(g.w * mm)} bound={GAP} need onValue={v => { if (v) onSet({ w: (v * M) / mm }); }} />
      <div className="fp-acts">
        <Button size="sm" variant="danger" onClick={onDrop}>{g.k === 'door' ? 'Удалить дверь' : 'Удалить окно'}</Button>
        <Button size="sm" variant="ghost" onClick={onDone}>Готово</Button>
      </div>
    </section>
  );
}

export function RoomList({ lv, on, onPick }: { lv: PlanLevel; on: string; onPick: (id: string) => void }) {
  const mm = unitMm(lv);
  const rooms = lv.rooms ?? [];
  return (
    <section className="fp-sec fp-list" aria-label="Помещения на плане">
      <div className="fp-list-h">
        <h3>Помещения {rooms.length > 0 && <span className="sec-n">{rooms.length}</span>}</h3>
        {rooms.length > 0 && mm > 0 && <span className="fp-note">{areaText(roomsArea(lv))}</span>}
      </div>
      {!rooms.length && <p className="fp-note">{lv.img ? 'Нажмите на плане внутрь комнаты, она появится здесь с размерами и площадью.' : 'Протяните на листе прямоугольник, комната появится здесь с размерами и площадью.'}</p>}
      <ul>
        {rooms.map(r => (
          <li key={r.id}>
            <button type="button" className={'fp-row' + (r.id === on ? ' on' : '')} aria-current={r.id === on || undefined} onClick={() => onPick(r.id)}>
              <span className="fp-row-t"><b>{r.name || 'Без названия'}</b></span>
              {mm > 0 && <span className="fp-row-v"><b>{areaText(roomArea(r.at, mm))}</b></span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
