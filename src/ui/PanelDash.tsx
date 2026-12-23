import { memo } from 'react';
import type { Calc } from '../core/types';
import { NB, fmt, fs, groupNo } from '../core/format';
import { cableName, inOf } from '../core/protection';
import { allocState } from './Totals';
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
const kw = (v: number): string => fmt(v, 1).replace(/,0$/, '');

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
    <section className="pd-c pd-g" data-t={x.l.type} aria-label={x.l.name || 'Без названия'}>
      <span className="pd-k"><span className="pd-no mono">{groupNo(i)}</span><b className="pd-name">{x.l.name || 'Без названия'}</b></span>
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

export const PanelDash = memo(function PanelDash({ a, sel, onOpen, onNet, onBalance }: { a: Calc; sel: string | null; onOpen: (id: string) => void; onNet: () => void; onBalance: () => void }) {
  const s = a.c.sub;
  const fed = s?.In ? a.Itot / s.In * 100 : 0;
  const st = s ? { pct: fed, k: toneOf(fed), text: 'Ток подщитка ' + fmt(a.Itot, 1) + ' А' } : allocState(a);
  const three = a.c.supply === 3;
  const inPct = a.inIn ? a.Itot / a.inIn * 100 : 0;
  const ph = a.phases;
  const mx = ph ? Math.max(ph.L1, ph.L2, ph.L3, 0.001) : 1;
  return (
    <section className={'pd' + (ph ? ' pd-3' : '')} aria-label="Табло щитка">
      <GroupCell a={a} sel={sel} onOpen={onOpen} />
      <button type="button" className="pd-c pd-p" onClick={onNet}>
        <span className="pd-k">Мощность</span>
        <span className="pd-row">
          <span className="pd-gauge">
            <Dial pct={st.pct} tone={st.k} />
            <span className="pd-gv mono">{Math.round(st.pct)}<small>%</small></span>
            <span className="pd-gk">{s ? 'автомата питания' : 'от выделенной'}</span>
          </span>
          <span className="pd-big">
            <b className="mono">{fmt(a.P / 1000, 1)}<small>{NB}кВт</small></b>
            {s ? <span>питание {s.In ? 'C' + s.In : '—'}{s.S ? ', ' + fs(s.S) + NB + 'мм²' : ''}</span> : <span>из {kw(a.c.alloc)}{NB}кВт</span>}
            <span>установлено {fmt(a.sumInst / 1000, 1)}{NB}кВт</span>
          </span>
        </span>
        <span className="vh">{st.text}. {s ? 'Открыть питание подщитка' : 'Изменить выделенную мощность'}</span>
      </button>
      <div className={'pd-c pd-i' + (!a.inIn && a.P > 0 ? ' bad' : '')}>
        <span className="pd-k">{three ? 'Ток макс. фазы' : 'Ток ввода'}</span>
        <span className="pd-row">
          <span className="pd-gauge">
            <Dial pct={inPct} tone={toneOf(inPct)} />
            <span className="pd-gv mono">{Math.round(inPct)}<small>%</small></span>
            <span className="pd-gk">вводного</span>
          </span>
          <span className="pd-big">
            <b className="mono">{fmt(a.Itot, 1)}<small>{NB}А</small></b>
            <span>вводной <span className="mono">{inOf(a)}</span></span>
          </span>
        </span>
      </div>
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
