import { memo } from 'react';
import type { Calc } from '../core/types';
import { NB, fmt, fs, plural, screenNo } from '../core/format';
import { devCard, devName, devNo } from '../core/panelcard';
import { STATUS } from '../core/norms';
import { Button, IconButton } from './kit';
import { IconBack, IconChev } from './Icons';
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

function Notes({ list, tone }: { list: string[]; tone: 'bad' | 'warn' | 'tip' }) {
  if (!list.length) return null;
  const word = tone === 'tip' ? ['совет', 'совета', 'советов'] as const : ['замечание', 'замечания', 'замечаний'] as const;
  return (
    <details className={'pd-n n-' + tone} open={tone !== 'tip'}>
      <summary><i aria-hidden="true">{tone === 'tip' ? 'i' : '!'}</i>{list.length + ' ' + plural(list.length, [...word])}</summary>
      <ul>{list.map(t => <li key={t}>{screenNo(t)}</li>)}</ul>
    </details>
  );
}

function DevCell({ a, at, onAt, onOpen }: { a: Calc; at: number; onAt: (i: number) => void; onOpen: (id: string) => void }) {
  const d = a.devs[at];
  if (!d) {
    return (
      <div className="pd-c pd-g pd-idle">
        <span className="pd-k">Аппарат</span>
        <p className="pd-hint">Нажмите на аппарат, и здесь появятся его номинал, кабель, нагрузка, потребители и замечания.</p>
        <ul className="pd-leg" aria-label="Цвет рычажка">
          <li><i className="ok" />норма</li>
          <li><i className="warn" />совет</li>
          <li><i className="bad" />нарушение</li>
        </ul>
      </div>
    );
  }
  const c = devCard(a, at);
  const own = !!d.lid;
  const type = own ? a.rows.find(x => x.l.id === d.lid)?.l.type : undefined;
  return (
    <section className="pd-c pd-g" data-t={type} aria-label={c.name}>
      <div className="pd-h">
        <span className="pd-k">{c.no && <span className="pd-no mono">{c.no}</span>}<b className="pd-name">{c.name}</b></span>
        {(own || c.status !== 'ok') && <span className={'pd-st ' + c.status}>{STATUS[c.status]}</span>}
        <IconButton label="Предыдущий аппарат" disabled={at === 0} onClick={() => onAt(at - 1)}><IconBack /></IconButton>
        <IconButton label="Следующий аппарат" disabled={at === a.devs.length - 1} onClick={() => onAt(at + 1)}><IconChev /></IconButton>
      </div>
      <div className="pd-row">
        {c.load && (
          <span className="pd-gauge">
            <Dial pct={c.load.pct} tone={toneOf(c.load.pct)} />
            <span className="pd-gv mono">{c.load.pct}<small>%</small></span>
            <span className="pd-gk">загрузка, расчёт</span>
          </span>
        )}
        <dl className="pd-kv">
          {c.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="mono">{v}</dd></div>)}
        </dl>
      </div>
      {c.chain.length > 1 && (
        <ol className="pd-ch" aria-label="Цепь от ввода">
          {c.chain.map(i => <li key={i}><button type="button" aria-current={i === at ? 'true' : undefined} onClick={() => onAt(i)}>{devNo(a, i) ? devNo(a, i) + ' ' + a.devs[i].label : a.devs[i].kind === 'in' ? 'Ввод ' + a.devs[i].label : devName(a, i)}</button></li>)}
        </ol>
      )}
      {own ? c.serves[0]?.apps.length > 0 && <p className="pd-ap"><span>Потребители: </span>{c.serves[0].apps.join(', ')}</p> : c.serves.length > 0 && (
        <details className="pd-sv" key={at}>
          <summary>{'Защищает ' + c.serves.length + ' ' + plural(c.serves.length, ['группу', 'группы', 'групп'])}</summary>
          <ul>{c.serves.map(s => <li key={s.i}><b className="mono">{s.no}</b> {s.name}{s.apps.length > 0 && <small>{s.apps.join(', ')}</small>}</li>)}</ul>
        </details>
      )}
      <Notes key={'n' + at} list={c.notes} tone={c.status === 'bad' ? 'bad' : 'warn'} />
      <Notes key={'t' + at} list={c.tips} tone="tip" />
      {d.lid && <span className="pd-a"><Button size="sm" onClick={() => onOpen(d.lid as string)}>Открыть группу</Button></span>}
    </section>
  );
}

export const PanelDash = memo(function PanelDash({ a, at, onAt, onOpen, onFeed, onBalance }: { a: Calc; at: number; onAt: (i: number) => void; onOpen: (id: string) => void; onFeed: () => void; onBalance: () => void }) {
  const s = a.c.sub;
  const fed = s?.In ? a.Itot / s.In * 100 : 0;
  const ph = a.phases;
  const mx = ph ? Math.max(ph.L1, ph.L2, ph.L3, 0.001) : 1;
  return (
    <section className={'pd' + (s && ph ? ' pd-3' : s || ph ? ' pd-2' : '')} aria-label="Табло щитка">
      <DevCell a={a} at={at} onAt={onAt} onOpen={onOpen} />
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
          <span className="pd-k">Фазы, расчёт<span className={'pd-imb ' + (a.imb > 25 ? 'warn' : 'ok')}>{a.imb > 25 ? 'перекос ' + fmt(a.imb, 0) + NB + '%' : 'ровно'}</span></span>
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
      <p className="pd-src">Токи, загрузка и перекос рассчитаны по приборам проекта. Это не показания приборов.</p>
    </section>
  );
});
