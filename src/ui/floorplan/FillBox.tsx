import { useState } from 'react';
import type { FillMiss, Filled } from '../../core/planfill';
import type { Gear } from '../../core/plangroups';
import { NB } from '../../core/format';
import { Button } from '../kit';

const WHAT: [FillMiss['what'], string][] = [
  ['name', 'Назовите помещение, чтобы Ampli понял, что в нём ставить'],
  ['light', 'Нет группы света'],
  ['socket', 'Нет группы розеток'],
  ['door', 'Нет двери, поэтому выключатель не поставлен'],
  ['wall', 'Не хватило места на стенах'],
  ['place', 'На плане нет комнаты для']
];

export type FillNote = Pick<Filled, 'miss' | 'wet' | 'full'>;

function GearPick({ gear, picked, onPick }: { gear: Gear[]; picked: string[]; onPick: (ids: string[]) => void }) {
  if (!gear.length) return null;
  return (
    <fieldset className="fp-gear">
      <legend>Своя группа для техники</legend>
      {gear.map(g => (
        <label key={g.id}>
          <input type="checkbox" checked={picked.includes(g.id)} onChange={e => onPick(e.target.checked ? [...picked, g.id] : picked.filter(x => x !== g.id))} />
          <span>{g.name}<small>{g.room}</small></span>
        </label>
      ))}
    </fieldset>
  );
}

export function FillBox({ note, rooms, ready, none, gear, onFill, onMake, onWalls }: {
  note: FillNote | null;
  rooms: boolean;
  ready: boolean;
  none: boolean;
  gear: Gear[];
  onFill: () => void;
  onMake: (gear: string[]) => void;
  onWalls: () => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const lost = note ? WHAT.map(([k, text]) => ({ k, text, at: note.miss.filter(m => m.what === k).map(m => m.room + (m.n && m.n > 1 ? ', ' + m.n + NB + 'шт' : '')) })).filter(x => x.at.length) : [];
  const can = rooms && ready;
  const lack = lost.some(x => x.k === 'light' || x.k === 'socket');
  const make = () => {
    onMake(picked);
    setPicked([]);
  };
  return (
    <section className="fp-sec fp-fill" aria-label="Точки по комнатам">
      <h3>Точки по комнатам</h3>
      <p className="fp-note">
        {!rooms ? 'Обведите комнаты, и Ampli сам предложит места розеток, выключателей и света.'
          : !ready ? 'Задайте масштаб и названия комнат, чтобы Ampli предложил места точек.'
            : none ? 'В проекте ещё нет групп. Ampli создаст группы света и розеток для этих комнат и поставит точки. Это практика, а не норма: проверьте и поправьте.'
              : 'Ampli предложит места по виду комнаты. Это практика, а не норма: проверьте и передвиньте.'}
      </p>
      {note && (lost.length > 0 || note.wet.length > 0 || note.full) && (
        <ul className="fp-lack">
          {lost.map(x => <li key={x.k}>{x.text}: <b>{x.at.join(', ')}</b></li>)}
          {note.wet.length > 0 && <li>Розетка только в зоне 3, дальше 60 см от края ванны и душа (СН 4.04.01-2019, п. 11.26). Проверьте место: <b>{note.wet.join(', ')}</b></li>}
          {note.full && <li>Поставлены не все точки: на этаже помещается 200, у группы 60</li>}
        </ul>
      )}
      {can && (none || lack) && <GearPick gear={gear} picked={picked.filter(x => gear.some(g => g.id === x))} onPick={setPicked} />}
      <div className="fp-acts">
        {!can ? <Button size="sm" onClick={onWalls}>Открыть «Стены»</Button>
          : none ? <Button size="sm" variant="tonal" className="fp-fill-go" onClick={make}>Создать группы и расставить точки</Button>
            : (
              <>
                {lack && <Button size="sm" variant="tonal" onClick={make}>Создать недостающие группы</Button>}
                <Button size="sm" variant={lack ? 'default' : 'tonal'} className="fp-fill-go" onClick={onFill}>Расставить точки</Button>
              </>
            )}
      </div>
    </section>
  );
}
