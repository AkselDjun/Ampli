import { useId, useState } from 'react';
import type { GapKind, PlanGap, PlanLevel, PlanRoom } from '../../core/planpoints';
import { CEIL_MAX, HOLE_MIN, PLAN_GRID, PLAN_T_MAX, isSquare } from '../../core/planpoints';
import type { Bound } from '../../core/limits';
import { unitMm } from '../../core/floorplan';
import type { GapEdit } from '../../core/roomplan';
import { DOOR_H, GAP_MAX, GAP_MIN, GAP_NAME, ROOM_MIN, WIN_H, WIN_LOW, boxOf, isFreeName, isRect, roomArea, roomGaps, roomsArea } from '../../core/roomplan';
import { ROOM_CHOICES } from '../../core/roomkinds';
import { NB, fmt, plural } from '../../core/format';
import { ChoiceField } from '../fields';
import { Button, Field } from '../kit';
import { NeedNet } from '../NeedNet';
import { NumField } from './PlanSide';
import { RoomMore, SideFields, SwingFields } from './SizeBox';
import type { RoomLabel, RoomLabels } from './useRoomLabels';

const M = 1000;
const sideBound = (mm: number): Bound => ({ min: ROOM_MIN / M, max: Math.ceil(mm / 10 - 1e-6) / 100, u: 'м', low: 'размер нужен в метрах', why: 'дальше край плана' });
const GAP: Bound = { min: GAP_MIN / M, max: GAP_MAX / M, u: 'м', low: 'ширина нужна в метрах', why: 'ширина нужна в метрах' };
const TALL: Bound = { min: HOLE_MIN / M, max: CEIL_MAX / M, u: 'м', low: 'высота нужна в метрах', why: 'высота нужна в метрах' };
const SILL: Bound = { min: 0, max: CEIL_MAX / M, u: 'м', low: 'высота нужна в метрах', why: 'высота нужна в метрах' };

const inM = (mm: number): string => fmt(mm / M, 2);
export const areaText = (m2: number): string => fmt(m2, 1) + NB + 'м²';

const gapsText = (gaps: PlanGap[], mm: number): string => gaps.map(g => GAP_NAME[g.k].toLowerCase() + ' ' + inM(g.w * mm) + NB + 'м').join(', ');

const fits = (name: string, said: string): boolean => name === said || (name.startsWith(said + ' ') && /^\d+$/.test(name.slice(said.length + 1)));

function LabelNote({ name, at, label, onTake }: { name: string; at: string; label: RoomLabel; onTake: (v: string) => void }) {
  const free = isFreeName(name);
  if (label.st === 'net') return free ? <NeedNet>Подпись прочитаем, когда связь появится. Название можно вписать вручную.</NeedNet> : null;
  const others = label.names.filter(n => !fits(name, n));
  const text = label.st === 'reading' ? 'Читаем подпись на снимке…'
    : label.st === 'fail' ? (free ? 'Подпись не прочиталась. Впишите название вручную.' : '')
    : !label.names.length ? (free && label.at === at ? 'Подписи внутри нет. Впишите название вручную.' : '')
    : others.length < label.names.length ? 'Название прочитано со снимка.'
    : label.names.length > 1 ? 'На снимке несколько подписей. Выберите название:' : '';
  return (
    <>
      <p className="fp-note" role="status" hidden={!text}>{text}</p>
      {others.length > 0 && <div className="fp-acts">{others.map(n => <Button key={n} size="sm" variant="tonal" onClick={() => onTake(n)}>Взять со снимка: {n}</Button>)}</div>}
    </>
  );
}

export function PathBox({ n, onClose, onBack, onCancel }: { n: number; onClose: () => void; onBack: () => void; onCancel: () => void }) {
  return (
    <section className="fp-sec fp-sel" aria-label="Контур помещения">
      <h3>Контур помещения <span className="sec-n" aria-live="polite">{n} {plural(n, ['угол', 'угла', 'углов'])}</span></h3>
      <div className="fp-acts">
        <Button size="sm" variant="primary" disabled={n < 3} onClick={onClose}>Замкнуть контур</Button>
        <Button size="sm" onClick={onBack}>Убрать последний угол</Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>Отмена</Button>
      </div>
    </section>
  );
}

export function RoomBox({ r, lv, zones, label, joining, bent, corner, onBent, onCorner, onName, onTake, onSize, onLevel, onJoin, onDrop, onDone }: {
  r: PlanRoom;
  lv: PlanLevel;
  zones: string[];
  label?: RoomLabel;
  joining: boolean;
  bent: boolean;
  corner: boolean;
  onBent: () => void;
  onCorner: () => void;
  onName: (v: string) => void;
  onTake: (v: string) => void;
  onSize: (w: number | null, h: number | null, from: PlanLevel) => void;
  onLevel: (v: PlanLevel) => void;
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
  const square = isSquare(r.at);
  return (
    <section className="fp-sec fp-sel" aria-label="Выбранное помещение">
      <h3><span className="fp-ln">{r.name || 'Без названия'}</span>{mm > 0 && <span className="sec-n" aria-live="polite">{areaText(roomArea(r.at, mm))}</span>}</h3>
      <Field id={id + 'n'} label="Название">
        <input id={id + 'n'} data-room={r.id} list={id + 'l'} maxLength={PLAN_T_MAX} value={r.name} onFocus={e => e.target.select()} onChange={e => onName(e.target.value)} />
      </Field>
      <datalist id={id + 'l'}>{[...new Set([...zones, ...ROOM_CHOICES])].map(n => <option key={n} value={n} />)}</datalist>
      {label && <LabelNote name={r.name} at={r.at.join()} label={label} onTake={onTake} />}
      {mm > 0 && isRect(r.at) && (
        <div className="fp-two" onFocus={() => setWas(lv)} onBlur={() => setWas(null)}>
          <NumField label="Ширина, м" start={inM((right - l) * mm)} bound={sideBound((PLAN_GRID - l) * mm)} need onValue={v => { if (v) onSize((v * M) / mm, null, from); }} />
          <NumField label="Длина, м" start={inM((b - t) * mm)} bound={sideBound((PLAN_GRID * lv.ratio - t) * mm)} need onValue={v => { if (v) onSize(null, (v * M) / mm, from); }} />
        </div>
      )}
      {mm > 0 && !isRect(r.at) && <SideFields r={r} lv={lv} onLevel={onLevel} />}
      {mm > 0 && <RoomMore r={r} lv={lv} onLevel={onLevel} />}
      {(bent || !square) && <p className="fp-note">Угол можно тянуть в любую сторону. Чтобы добавить угол, нажмите «+» в середине стены.</p>}
      <p className="fp-note">{gaps.length ? 'Проёмы: ' + gapsText(gaps, mm) + '.' : 'Дверей и окон пока нет: выберите «Дверь» или «Окно» и нажмите на стену.'}</p>
      <div className="fp-acts">
        {corner && <Button size="sm" disabled={r.at.length <= 6} onClick={onCorner}>Удалить угол</Button>}
        {square && !bent && <Button size="sm" aria-pressed={joining} onClick={onJoin}>{joining ? 'Не добавлять часть' : 'Добавить часть'}</Button>}
        {square && <Button size="sm" aria-pressed={bent} onClick={onBent}>Косые стены</Button>}
        <Button size="sm" variant="danger" onClick={onDrop}>Удалить помещение</Button>
        <Button size="sm" variant="ghost" onClick={onDone}>Готово</Button>
      </div>
    </section>
  );
}

export function GapBox({ g, lv, onSet, onDrop, onDone }: { g: PlanGap; lv: PlanLevel; onSet: (v: GapEdit) => void; onDrop: () => void; onDone: () => void }) {
  const mm = unitMm(lv);
  return (
    <section className="fp-sec fp-sel" aria-label="Выбранный проём">
      <h3>{GAP_NAME[g.k]}</h3>
      <ChoiceField<GapKind> name={'gap-' + g.id} label="Что здесь" value={g.k} items={[['door', GAP_NAME.door], ['win', GAP_NAME.win]]} onChange={k => onSet({ k })} />
      <NumField key={g.id} label="Ширина, м" start={inM(g.w * mm)} bound={GAP} need onValue={v => { if (v) onSet({ w: (v * M) / mm }); }} />
      <div className={g.k === 'win' ? 'fp-two' : undefined}>
        <NumField key={g.id + g.k + 'h'} label="Высота, м" start={g.h === undefined ? '' : inM(g.h)} bound={TALL} hint={'обычно ' + inM(g.k === 'door' ? DOOR_H : WIN_H)} onValue={v => onSet({ h: v === undefined ? null : Math.round(v * M) })} />
        {g.k === 'win' && <NumField key={g.id + 'b'} label="От пола, м" start={g.b === undefined ? '' : inM(g.b)} bound={SILL} hint={'обычно ' + inM(WIN_LOW)} onValue={v => onSet({ b: v === undefined ? null : Math.round(v * M) })} />}
      </div>
      {g.k === 'door' && mm > 0 && <SwingFields g={g} lv={lv} onSwing={o => onSet({ o })} />}
      <div className="fp-acts">
        <Button size="sm" variant="danger" onClick={onDrop}>{g.k === 'door' ? 'Удалить дверь' : 'Удалить окно'}</Button>
        <Button size="sm" variant="ghost" onClick={onDone}>Готово</Button>
      </div>
    </section>
  );
}

export function RoomList({ lv, on, labels, onPick }: { lv: PlanLevel; on: string; labels?: Pick<RoomLabels, 'busy' | 'unread' | 'readAll'>; onPick: (id: string) => void }) {
  const mm = unitMm(lv);
  const rooms = lv.rooms ?? [];
  return (
    <section className="fp-sec fp-list" aria-label="Помещения на плане">
      <div className="fp-list-h">
        <h3>Помещения {rooms.length > 0 && <span className="sec-n">{rooms.length}</span>}</h3>
        {rooms.length > 0 && mm > 0 && <span className="fp-note">{areaText(roomsArea(lv))}</span>}
      </div>
      {!rooms.length && <p className="fp-note">{lv.img ? 'Нажмите на плане внутрь комнаты, она появится здесь с размерами и площадью.' : 'Протяните на листе прямоугольник, комната появится здесь с размерами и площадью.'}</p>}
      {labels?.busy ? <p className="fp-note" role="status">Читаем подписи на снимке…</p>
        : !!labels?.unread.length && <div className="fp-acts"><Button size="sm" variant="tonal" onClick={labels.readAll}>Подписать по снимку</Button></div>}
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
