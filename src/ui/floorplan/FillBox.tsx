import type { FillMiss, Filled } from '../../core/planfill';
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

export function FillBox({ note, rooms, ready, onFill, onWalls }: { note: FillNote | null; rooms: boolean; ready: boolean; onFill: () => void; onWalls: () => void }) {
  const lost = note ? WHAT.map(([k, text]) => ({ k, text, at: note.miss.filter(m => m.what === k).map(m => m.room + (m.n && m.n > 1 ? ', ' + m.n + NB + 'шт' : '')) })).filter(x => x.at.length) : [];
  return (
    <section className="fp-sec fp-fill" aria-label="Точки по комнатам">
      <h3>Точки по комнатам</h3>
      <p className="fp-note">
        {!rooms ? 'Обведите комнаты, и Ampli сам предложит места розеток, выключателей и света.'
          : ready ? 'Ampli предложит места по виду комнаты. Это практика, а не норма: проверьте и передвиньте.'
            : 'Задайте масштаб и названия комнат, чтобы Ampli предложил места точек.'}
      </p>
      {note && (lost.length > 0 || note.wet.length > 0 || note.full) && (
        <ul className="fp-lack">
          {lost.map(x => <li key={x.k}>{x.text}: <b>{x.at.join(', ')}</b></li>)}
          {note.wet.length > 0 && <li>Розетка только в зоне 3, дальше 60 см от края ванны и душа (СН 4.04.01-2019, п. 11.26). Проверьте место: <b>{note.wet.join(', ')}</b></li>}
          {note.full && <li>Поставлены не все точки: на этаже помещается 200, у группы 60</li>}
        </ul>
      )}
      <div className="fp-acts">
        {rooms && ready
          ? <Button size="sm" variant="tonal" className="fp-fill-go" onClick={onFill}>Расставить точки</Button>
          : <Button size="sm" onClick={onWalls}>Открыть «Стены»</Button>}
      </div>
    </section>
  );
}
