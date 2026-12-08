import type { Calc, Line, LineResult, Photo } from '../core/types';
import type { Action } from '../store/reducer';
import { fmt, plural } from '../core/format';
import { fieldErr } from '../core/limits';
import { whyRows } from '../core/why';
import { Disclosure, UnitField } from './fields';
import { PhotoStrip } from './PhotoStrip';
import '../styles/devset.css';

const MEAS = ['zs', 'ins', 'leak', 'rcd'] as const;

export function MeasFold({ l, r, photos, open, onToggle, dispatch }: { l: Line; r: LineResult | null; photos: Photo[]; open: boolean; onToggle: (v: boolean) => void; dispatch: (x: Action) => void }) {
  const mine = photos.filter(ph => ph.line === l.id);
  const nMeas = MEAS.filter(k => String(l.meas?.[k] ?? '').trim() !== '').length;
  const sum = [nMeas ? nMeas + ' ' + plural(nMeas, ['замер', 'замера', 'замеров']) : '', mine.length ? mine.length + ' фото' : ''].filter(Boolean).join(', ');
  const set = (field: typeof MEAS[number]) => (value: string) => dispatch({ t: 'lineMeas', id: l.id, field, value });
  return (
    <Disclosure className="meas" title="Замеры и фото" summary={sum} open={open} onToggle={onToggle}>
      <div className="set-list meas-rows">
        <UnitField row label="Петля фаза-нуль" unit="Ом" aria="Замер петли фаза-нуль, Ом" value={l.meas?.zs} err={fieldErr('zs', l.meas?.zs)} onChange={set('zs')} />
        <UnitField row label="Изоляция" unit="МОм" aria="Замер сопротивления изоляции, МОм" value={l.meas?.ins} err={fieldErr('ins', l.meas?.ins)} onChange={set('ins')} />
        <UnitField row label="Ток утечки" unit="мА" aria="Замер тока утечки, мА" value={l.meas?.leak} err={fieldErr('leak', l.meas?.leak)} onChange={set('leak')} />
        {r?.rcd && <UnitField row label="Отключение УЗО при IΔn" unit="мс" inputMode="numeric" aria="Замер времени отключения УЗО, мс" placeholder={'до ' + fmt(r.rcdLim, 0)} value={l.meas?.rcd} err={fieldErr('rcd', l.meas?.rcd)} onChange={set('rcd')} />}
      </div>
      <div className="blk">
        <span className="lbl">Фото группы</span>
        <PhotoStrip
          name="line"
          line={l.id}
          tags={['before', 'after', 'wall', 'plate', 'meas']}
          total={photos.length}
          photos={mine}
          onAdd={photo => dispatch({ t: 'photoAdd', photo })}
          onDel={id => dispatch({ t: 'photoDel', id })}
          onNote={(id, value) => dispatch({ t: 'photoNote', id, value })}
          onTraces={(id, traces) => dispatch({ t: 'photoTraces', id, traces })}
        />
      </div>
    </Disclosure>
  );
}

export function WhyFold({ l, r, a, open, onToggle }: { l: Line; r: LineResult; a: Calc; open: boolean; onToggle: (v: boolean) => void }) {
  return (
    <Disclosure className="why-in" title="Как посчитано" summary="формулы и пункты норм" open={open} onToggle={onToggle} bodyTag="dl" bodyClass="why-b">
      {whyRows(l, r, a.c).map(w => (
        <div key={w.title} style={{ display: 'contents' }}>
          <dt>{w.title}</dt>
          <dd>
            <span className="w-f">{w.formula}</span>
            {w.note && <span className="w-n">{w.note}</span>}
          </dd>
        </div>
      ))}
    </Disclosure>
  );
}
