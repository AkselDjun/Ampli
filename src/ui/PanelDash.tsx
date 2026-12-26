import { memo } from 'react';
import type { Calc } from '../core/types';
import { NB, fmt, fs, groupNo } from '../core/format';
import { cableName } from '../core/protection';
import { Button } from './kit';
import '../styles/paneldash.css';

type Tone = 'ok' | 'warn' | 'bad';

const R = 40;
const at = (f: number, r: number): [number, number] => {
  const t = Math.PI - Math.PI * f;
  return [50 + r * Math.cos(t), 48 - r * Math.sin(t)];
};
const ARC = 'M10 48 A40 40 0 0 1 90 48';

function Dial({ pct, tone, mark = 90 }: { pct: number; tone: Tone; mark?: number }) {
  const v = Math.max(0, Math.min(100, pct));
  const [x1, y1] = at(mark / 100, R - 7);
  const [x2, y2] = at(mark / 100, R + 5);
  return (
    <svg className={'pd-dial ' + tone} viewBox="0 0 100 54" aria-hidden="true">
      <path className="pd-dial-t" d={ARC} pathLength="100" />
      <path className="pd-dial-v" d={ARC} pathLength="100" strokeDasharray={v + ' 100'} />
      <line className="pd-dial-m" x1={x1} y1={y1} x2={x2} y2={y2} />
    </svg>
  );
}

const toneOf = (pct: number): Tone => (pct > 100 ? 'bad' : pct > 90 ? 'warn' : 'ok');

function GroupCell({ a, sel, onOpen }: { a: Calc; sel: string | null; onOpen: (id: string) => void }) {
  const i = sel ? a.rows.findIndex(x => x.l.id === sel) : -1;
  const x = i >= 0 ? a.rows[i] : null;
  if (!x || x.r.empty) {
    return (
      <div className="pd-c pd-g pd-idle">
        <span className="pd-k">Группа</span>
        <p className="pd-hint">Нажмите на автомат на рейке, и здесь появятся его ток, загрузка, кабель и потеря напряжения.</p>
        <ul className="pd-leg" aria-label="Цвет рычажка">
          <li><i className="ok" />норма</li>
          <li><i className="warn" />совет</li>
          <li><i className="bad" />нарушение</li>
        </ul>
      </div>
    );
  }
  const r = x.r;
  const load = r.In ? r.I / r.In * 100 : 0;
  const drop = r.limit ? r.drop / r.limit * 100 : 0;
  const three = a.c.supply === 3;
  return (
    <section className="pd-c pd-g" data-t={x.l.type} aria-label={x.l.name.trim() || 'Без названия'}>
      <span className="pd-k"><span className="pd-no mono">{groupNo(i)}</span><b className="pd-name">{x.l.name.trim() || 'Без названия'}</b></span>
      <div className="pd-row">
        <span className="pd-gauge">
          <Dial pct={load} tone={toneOf(load)} />
          <span className="pd-gv mono">{Math.round(load)}<small>%</small></span>
          <span className="pd-gk">загрузка</span>
        </span>
        <dl className="pd-kv">
          <div><dt>Автомат</dt><dd className="mono">{r.In ? r.curve + r.In : '—'}</dd></div>
          <div><dt>Ток</dt><dd className="mono">{fmt(r.I, 1)}{NB}А</dd></div>
          {r.S ? <div><dt>Кабель</dt><dd className="mono">{cableName(r)}</dd></div> : null}
          {r.limit ? <div><dt>Потеря U</dt><dd className={'mono' + (drop > 100 ? ' bad' : '')}>{fmt(r.drop, 1)} из {fmt(r.limit, 0)}{NB}%</dd></div> : null}
          {r.rcd && !r.rcbo && r.zone ? <div><dt>УЗО</dt><dd>{r.zone}</dd></div> : null}
          {r.rcbo ? <div><dt>Защита</dt><dd>дифавтомат</dd></div> : null}
          {x.l.phase && three ? <div><dt>Фаза</dt><dd className="mono">{x.l.phase}</dd></div> : null}
        </dl>
      </div>
      <span className="pd-a"><Button size="sm" onClick={() => onOpen(x.l.id)}>Открыть группу</Button></span>
    </section>
  );
}

export const PanelDash = memo(function PanelDash({ a, sel, onOpen, onFeed, onBalance }: { a: Calc; sel: string | null; onOpen: (id: string) => void; onFeed: () => void; onBalance: () => void }) {
  const s = a.c.sub;
  const fed = s?.In ? a.Itot / s.In * 100 : 0;
  const ph = a.phases;
  const mx = ph ? Math.max(ph.L1, ph.L2, ph.L3, 0.001) : 1;
  return (
    <section className={'pd' + (s && ph ? ' pd-3' : s || ph ? ' pd-2' : '')} aria-label="Табло щитка">
      <GroupCell a={a} sel={sel} onOpen={onOpen} />
      {s && (
        <button type="button" className="pd-c pd-p" onClick={onFeed}>
          <span className="pd-k">Питание подщитка</span>
          <span className="pd-row">
            <span className="pd-gauge">
              <Dial pct={fed} tone={toneOf(fed)} />
              <span className="pd-gv mono">{Math.round(fed)}<small>%</small></span>
              <span className="pd-gk">автомата питания</span>
            </span>
            <span className="pd-big">
              <b className="mono">{fmt(a.Itot, 1)}<small>{NB}А</small></b>
              <span>{s.In ? 'C' + s.In : '—'}{s.S ? ', ' + fs(s.S) + NB + 'мм²' : ''}</span>
            </span>
          </span>
          <span className="vh">Открыть питание подщитка</span>
        </button>
      )}
      {ph && (
        <div className="pd-c pd-f">
          <span className="pd-k">Фазы<span className={'pd-imb ' + (a.imb > 25 ? 'warn' : 'ok')}>{a.imb > 25 ? 'перекос ' + fmt(a.imb, 0) + NB + '%' : 'ровно'}</span></span>
          <span className="pd-bars">
            {(['L1', 'L2', 'L3'] as const).map(k => (
              <span className="pd-bar" key={k} data-ph={k}>
                <span className="pd-bar-t" aria-hidden="true"><i style={{ transform: 'scaleY(' + Math.min(1, ph[k] / mx) + ')' }} /></span>
                <b className="mono">{fmt(ph[k], 1)}{NB}А</b>
                <span>{k}</span>
              </span>
            ))}
          </span>
          <span className="pd-a"><Button size="sm" onClick={onBalance}>Выровнять</Button></span>
        </div>
      )}
    </section>
  );
});
