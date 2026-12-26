import type { ReactNode } from 'react';
import type { FloorKind, ItemKind, WallKind } from '../../core/planpoints';
import type { Flat3, Item3 } from '../../core/flat3d';
import type { Bound } from '../../core/limits';
import type { Step } from './scene';
import { FLOORS, ITEM_MAX, ITEM_MIN, WALLS } from '../../core/planpoints';
import { FLOOR_NAME, WALL_NAME } from '../../core/flatlook';
import { WARES, WARE_SETS } from '../../core/furnish';
import { fmt } from '../../core/format';
import { Button, IconButton } from '../kit';
import { IconClose } from '../Icons';
import { NumField } from '../floorplan/PlanSide';

const SIZE: Bound = { min: ITEM_MIN / 1000, max: ITEM_MAX / 1000, u: 'м', low: 'размер нужен в метрах', why: 'размер нужен в метрах' };
const PUSH: [Step, string, string][] = [['left', 'Сдвинуть влево на 5 см', 'M20 12H5M11 5l-7 7 7 7'], ['right', 'Сдвинуть вправо на 5 см', 'M4 12h15M13 5l7 7-7 7'], ['fwd', 'Сдвинуть от себя на 5 см', 'M12 20V5M5 11l7-7 7 7'], ['back', 'Сдвинуть к себе на 5 см', 'M12 4v15M5 13l7 7 7-7']];

function Swatches<T extends string>({ title, name, value, items, onPick }: { title: string; name: string; value: T; items: [T, string][]; onPick: (v: T) => void }) {
  return (
    <fieldset className="v3-sw">
      <legend>{title}: {items.find(q => q[0] === value)?.[1]}</legend>
      <div>
        {items.map(([v, label]) => (
          <label key={v} data-tip={label}>
            <input type="radio" name={name} checked={v === value} aria-label={label} onChange={() => onPick(v)} />
            <i data-v={v} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function FurnishPanel({ flat, room, item, note, history, onRoom, onFloor, onWall, onAdd, onFill, onClear, onSize, onTurn, onPush, onDrop, onPick, onClose }: {
  flat: Flat3;
  room: number;
  item?: Item3;
  note: string;
  history: ReactNode;
  onRoom: (i: number) => void;
  onFloor: (v: FloorKind) => void;
  onWall: (v: WallKind) => void;
  onAdd: (k: ItemKind) => void;
  onFill: (all: boolean) => void;
  onClear: () => void;
  onSize: (v: Partial<Pick<Item3, 'w' | 'd' | 'h'>>) => void;
  onTurn: () => void;
  onPush: (s: Step) => void;
  onDrop: () => void;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const r = flat.rooms[room];
  const own = flat.items.filter(q => q.room === room);
  return (
    <aside className="v3-kit" aria-label="Мебель и отделка">
      <header>
        <h3>Мебель и отделка</h3>
        {history}
        <IconButton label="Закрыть мебель и отделку" onClick={onClose}><IconClose /></IconButton>
      </header>
      <p className="v3-say" role="status">{note}</p>
      {item && (
        <section aria-label="Выбранный предмет">
          <h4>{WARES[item.k].name}</h4>
          <div className="v3-dims" key={item.id}>
            <NumField label="Ширина, м" start={fmt(item.w, 2)} bound={SIZE} need onValue={w => { if (w) onSize({ w }); }} />
            <NumField label="Глубина, м" start={fmt(item.d, 2)} bound={SIZE} need onValue={d => { if (d) onSize({ d }); }} />
            <NumField label="Высота, м" start={fmt(item.h, 2)} bound={SIZE} need onValue={h => { if (h) onSize({ h }); }} />
          </div>
          <div className="v3-row">
            {PUSH.map(([s, label, d]) => (
              <IconButton key={s} label={label} onClick={() => onPush(s)}>
                <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
              </IconButton>
            ))}
            <Button size="sm" onClick={onTurn}>Повернуть</Button>
            <Button size="sm" variant="danger" onClick={onDrop}>Убрать предмет</Button>
          </div>
        </section>
      )}
      <section aria-label="Комната">
        <label className="v3-f"><span>Комната</span>
          <select value={room} onChange={e => onRoom(Number(e.target.value))}>
            {flat.rooms.map((q, k) => <option key={q.id} value={k}>{q.name || 'Без названия'}</option>)}
          </select>
        </label>
        <Swatches<FloorKind> title="Пол" name="v3-floor" value={r.floor} items={FLOORS.map(v => [v, FLOOR_NAME[v]])} onPick={onFloor} />
        <Swatches<WallKind> title="Стены" name="v3-wall" value={r.paint} items={WALLS.map(v => [v, WALL_NAME[v]])} onPick={onWall} />
        <div className="v3-row">
          <Button size="sm" variant="tonal" onClick={() => onFill(false)}>{own.length ? 'Дополнить комнату' : 'Обставить комнату'}</Button>
          <Button size="sm" onClick={() => onFill(true)}>Обставить всё</Button>
          {flat.items.length > 0 && <Button size="sm" variant="quiet" onClick={onClear}>Убрать всю мебель</Button>}
        </div>
      </section>
      {own.length > 0 && (
        <details>
          <summary>В комнате <span className="sec-n">{own.length}</span></summary>
          <ul className="v3-goods">{own.map(q => <li key={q.id}><button type="button" aria-pressed={q.id === item?.id} onClick={() => onPick(q.id)}>{WARES[q.k].name}</button></li>)}</ul>
        </details>
      )}
      {(Object.keys(WARE_SETS) as (keyof typeof WARE_SETS)[]).map(s => (
        <details key={s}>
          <summary>{WARE_SETS[s]}</summary>
          <ul className="v3-goods">
            {(Object.keys(WARES) as ItemKind[]).filter(k => WARES[k].set === s).map(k => (
              <li key={k}><button type="button" aria-label={'Поставить: ' + WARES[k].name} onClick={() => onAdd(k)}>{WARES[k].name}<small>{fmt(WARES[k].w, 2)} × {fmt(WARES[k].d, 2)}</small></button></li>
            ))}
          </ul>
        </details>
      ))}
    </aside>
  );
}
