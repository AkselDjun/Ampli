import { useId, useState } from 'react';
import type { Photo } from '../../core/types';
import type { PartStart } from '../../core/partedit';
import { PART_LOADS, PART_ROOMS, SCENARIOS } from '../../core/partedit';
import { PART_MAX } from '../../core/partdata';
import { Field } from '../kit';
import { IconCamera, IconDone, IconPanel } from '../Icons';
import { Picks } from './bits';
import { ShotButton } from './ShotButton';
import { PANEL_AT, keepShot, roomAt } from './usePartPhotos';
import '../../styles/part.css';
import '../../styles/partstart.css';

export interface StartValue extends PartStart {
  room: string;
  load: string;
  address: string;
  panel: Photo[];
  shots: Photo[];
}

export const START: StartValue = { scen: 'room', room: 'Кухня', load: PART_LOADS[0], address: '', panel: [], shots: [] };

const asked = (v: StartValue): 'room' | 'load' | undefined => (v.shots.length && v.scen === 'power' ? 'load' : SCENARIOS.find(s => s.id === v.scen)?.ask);

export const startOf = (v: StartValue): PartStart => {
  const ask = asked(v);
  const room = ask === 'room' ? v.room.trim() : v.shots.length ? 'Комната' : '';
  return { scen: v.scen, ...(room ? { room } : {}), ...(ask === 'load' && v.load ? { load: v.load } : {}) };
};

export const startPhotos = (v: StartValue): Photo[] => [...v.panel, ...v.shots.map(s => ({ ...s, line: roomAt(startOf(v).room ?? 'Комната') }))];

export function StartForm({ v, onChange }: { v: StartValue; onChange: (f: (v: StartValue) => StartValue) => void }) {
  const uid = useId();
  const [busy, setBusy] = useState('');
  const ask = asked(v);
  const own = !PART_ROOMS.includes(v.room);
  const add = (to: 'panel' | 'shots') => async (files: FileList | null) => {
    setBusy(to);
    for (const f of Array.from(files ?? []).slice(0, 10)) {
      const ph = await keepShot(f, to === 'panel' ? PANEL_AT : roomAt('Комната'), 'before');
      if (ph) onChange(x => ({ ...x, [to]: [...x[to], ph] }));
    }
    setBusy('');
  };
  return (
    <div className="pw-start">
      <section className="pw-st-shots" aria-labelledby={uid + 'ph'}>
        <h3 id={uid + 'ph'}>Фото «до» <small>по желанию</small></h3>
        <div className="pw-tiles">
          <ShotButton className="pw-tile" busy={busy === 'panel'} testId="pw-start-panel" onFiles={add('panel')}>
            {v.panel.length ? <IconDone /> : <IconPanel />}<b>Щиток</b><small>{v.panel.length ? 'Снято: ' + v.panel.length : 'С открытой крышкой'}</small>
          </ShotButton>
          <ShotButton className="pw-tile" busy={busy === 'shots'} multiple testId="pw-start-room" onFiles={add('shots')}>
            {v.shots.length ? <IconDone /> : <IconCamera />}<b>Помещение</b><small>{v.shots.length ? 'Снято: ' + v.shots.length : 'Стены с точками'}</small>
          </ShotButton>
        </div>
      </section>
      <fieldset className="pw-scen">
        <legend>Что делаем</legend>
        <div className="pw-scens">
          {SCENARIOS.map(s => (
            <label key={s.id} className="pw-big">
              <input type="radio" name={uid + 's'} checked={v.scen === s.id} onChange={() => onChange(x => ({ ...x, scen: s.id }))} />
              <span><b>{s.title}</b><small>{s.hint}</small></span>
            </label>
          ))}
        </div>
      </fieldset>
      {ask === 'room' && (
        <>
          <Picks<string> label="Какое помещение" value={own ? '' : v.room} items={[...PART_ROOMS.map((r): readonly [string, string] => [r, r]), ['', 'Другое']]} onPick={r => onChange(x => ({ ...x, room: r }))} />
          {own && <Field id={uid + 'r'} label="Название помещения"><input id={uid + 'r'} type="text" autoComplete="off" maxLength={PART_MAX.name} value={v.room} onChange={e => { const { value } = e.target; onChange(x => ({ ...x, room: value })); }} /></Field>}
        </>
      )}
      {ask === 'load' && <Picks<string> label="Какой прибор" value={v.load} items={[...PART_LOADS.map((r): readonly [string, string] => [r, r]), ['', 'Другой']]} onPick={load => onChange(x => ({ ...x, load }))} />}
      <Field id={uid + 'a'} label="Адрес" hint="Можно вписать потом"><input id={uid + 'a'} type="text" autoComplete="off" maxLength={120} value={v.address} onChange={e => { const { value } = e.target; onChange(x => ({ ...x, address: value })); }} /></Field>
    </div>
  );
}
