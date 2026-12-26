import type { Calc, Row } from '../core/types';
import type { FaultCase, FaultKind, TripState } from '../core/fault';
import { faultText } from '../core/fault';
import { fmt, groupNo } from '../core/format';
import { Seg, Tip } from './common';
import { Button, Pill } from './kit';
import type { Tone } from './kit';

const STATE: Record<TripState, [string, Tone]> = {
  trip: ['Отключится', 'bad'],
  maybe: ['Может отключиться', 'warn'],
  hold: ['Останется включён', 'ok'],
  none: ['Не реагирует', 'none']
};

const ROLE = { in: 'Вводной', uzo: 'УЗО', group: 'Группа' } as const;

export function FaultHead({ f }: { f: FaultCase }) {
  const tone: Tone = f.verdict === 'sel' || f.verdict === 'rcd' ? 'ok' : (f.verdict === 'maybe' ? 'warn' : 'bad');
  return (
    <p className="pp-kz-res" aria-live="polite"><Pill tone={tone}>{f.verdict === 'none' ? 'Нет селективности' : (f.verdict === 'maybe' ? 'Под вопросом' : (f.verdict === 'slow' ? 'Медленно' : 'Селективно'))}</Pill>{' ' + faultText(f)}</p>
  );
}

export function FaultBox({ a, lines, f, onLid, onKind, onAt, onRepeat }: {
  a: Calc;
  lines: Row[];
  f: FaultCase;
  onLid: (id: string) => void;
  onKind: (k: FaultKind) => void;
  onAt: (m: number) => void;
  onRepeat: () => void;
}) {
  const x = a.rows[f.row];
  const step = f.len > 20 ? 1 : 0.5;
  const mark = f.safeFrom !== null && f.safeFrom > 0 && f.safeFrom < f.len ? f.safeFrom / f.len * 100 : null;
  return (
    <div className="pp-kz">
      <div className="kz-ctl">
        <div className="f">
          <label className="lbl" htmlFor="kz-line">Группа</label>
          <select id="kz-line" value={f.lid} onChange={e => onLid(e.target.value)}>
            {lines.map(y => <option key={y.l.id} value={y.l.id}>{groupNo(a.rows.indexOf(y)) + ' ' + (y.l.name.trim() || 'Без названия') + ' · ' + y.r.curve + y.r.In}</option>)}
          </select>
        </div>
        <div className="f">
          <span className="lbl" id="kz-kind">Замыкание</span>
          <Seg name="kz-kind" labelledBy="kz-kind" value={f.kind} items={[['ln', 'Фаза на ноль'], ['pe', 'На корпус']]} onChange={onKind} />
        </div>
      </div>
      <div className="f kz-at">
        <span className="lbl-row">
          <label className="lbl" htmlFor="kz-at">Место КЗ</label>
          <b className="mono kz-m">{f.at <= 0 ? 'у щитка' : fmt(f.at, f.at < 10 ? 1 : 0) + ' из ' + fmt(f.len, 0) + ' м'}</b>
        </span>
        <div className="kz-track" style={mark === null ? undefined : { ['--kz-safe' as string]: mark + '%' }}>
          <input id="kz-at" type="range" min={0} max={Math.max(f.len, step)} step={step} value={f.at} disabled={f.len <= 0} aria-valuetext={f.at <= 0 ? 'У щитка' : fmt(f.at, 1) + ' метра от щитка'} onChange={e => onAt(Number(e.target.value))} />
        </div>
        <small className="kz-ends"><span>У щитка</span><span>{x.l.name || 'Конец линии'}{f.len > 0 ? ', ' + fmt(f.len, 0) + ' м' : ''}</span></small>
      </div>
      <ol className="kz-chain" aria-label="Цепочка аппаратов от ввода до места КЗ">
        {f.chain.map(l => (
          <li key={l.i} className={'kz-l s-' + l.state}>
            <span className="kz-n"><small>{ROLE[l.role]}</small><b className="mono">{l.role === 'group' ? groupNo(f.row) + ' ' + l.label : l.label}</b></span>
            <Pill tone={STATE[l.state][1]}>{STATE[l.state][0]}</Pill>
            <small className="kz-why">{l.why}.</small>
          </li>
        ))}
        <li className="kz-l kz-pt"><span className="kz-n"><small>Место КЗ</small><b className="mono">{fmt(f.ik, 0)} А</b></span></li>
      </ol>
      <div className="kz-foot">
        <Button size="sm" variant="tonal" onClick={onRepeat}>Показать ещё раз</Button>
        <Tip label="Как считается">Ток КЗ: 230 В делить на петлю сети и сопротивление фазного и нулевого или защитного провода до места замыкания, по замеру петли, если он есть. Автомат отключается мгновенно, когда ток выше зоны мгновенного расцепления, в зоне может отключиться, ниже отключает только тепловой расцепитель с задержкой (ГОСТ IEC 60898-1: B 3–5 In, C 5–10 In, D 10–20 In). Модульные автоматы срабатывают за несколько миллисекунд, поэтому вводной отключится вместе с группой, если ток КЗ выше его зоны. УЗО не видит замыкание фазы на ноль, а при замыкании на корпус отключает всё помещение. Это оценка по расчёту, а не замер.</Tip>
      </div>
    </div>
  );
}
