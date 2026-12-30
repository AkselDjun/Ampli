import { useId, useMemo, useState } from 'react';
import type { Calc } from '../core/types';
import { MAIN_PANEL, allCalcs, docNo } from '../core/boards';
import { findGroups, panelMap, passId } from '../core/passfind';
import { plural, screenNo } from '../core/format';
import { ROWLEN } from '../core/norms';
import { DevFace } from './DevFace';
import '../styles/client.css';
import '../styles/passpanel.css';

export function PassFind({ a }: { a: Calc }) {
  const id = useId();
  const [q, setQ] = useState('');
  const hits = useMemo(() => findGroups(a, q), [a, q]);
  const maps = useMemo(() => allCalcs(a).map(x => ({ a: x, name: x.c.sub?.name ?? MAIN_PANEL, rows: panelMap(x), lids: new Set(x.rows.map(y => y.l.id)) })), [a]);
  const on = new Set(hits.map(h => h.lid));
  const go = (no: string) => {
    const el = document.getElementById(passId(no));
    el?.scrollIntoView({ block: 'center' });
    el?.focus();
  };
  return (
    <section className="pp-find" aria-labelledby={id + 'h'}>
      <h2 id={id + 'h'}>Найти автомат</h2>
      <label className="pp-find-in" htmlFor={id}>
        <span>Помещение, прибор или номер группы</span>
        <input id={id} type="search" value={q} maxLength={60} autoComplete="off" placeholder="Например, кухня или стиральная" onChange={e => setQ(e.target.value)} />
      </label>
      <p className="pp-find-n" role="status">{q.trim() ? (hits.length ? 'Найдено: ' + hits.length + ' ' + plural(hits.length, ['автомат', 'автомата', 'автоматов']) : 'Ничего не нашлось. Попробуйте другое слово') : ''}</p>
      {maps.map((m, k) => {
        const own = hits.filter(h => m.lids.has(h.lid));
        const title = maps.length > 1 ? m.name : 'Щиток';
        return (
          <div className="pp-mapw" key={k}>
            {maps.length > 1 && <p className="pp-map-t" aria-hidden="true">{m.name}</p>}
            <div className={'pp-map' + (on.size ? ' seek' : '')} style={{ ['--n' as string]: ROWLEN[m.a.size] }} role="img" aria-label={own.length ? title + ', подсвечены найденные автоматы' : title}>
              {m.rows.map((row, i) => (
                <div className="pp-row" key={i}>
                  {row.map((c, j) => (
                    <span key={j} className={'pp-cell' + (c.lid && on.has(c.lid) ? ' hit' : '') + (c.lids?.some(x => on.has(x)) ? ' up' : '')} style={{ gridColumn: 'span ' + c.mod }}><DevFace d={m.a.devs[c.at]} sub={c.lid ? '' : screenNo(m.a.devs[c.at].sub)} dead={false} /><b>{/^\d+$/.test(c.label) ? <><span className="pp-g">Г</span>{docNo(c.label).slice(1)}</> : c.label}</b></span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        );
      })}
      {hits.length > 0 && (
        <ul className="pp-hits">
          {hits.map(h => (
            <li key={h.lid}>
              <button type="button" onClick={() => go(h.no)}>
                <b>{docNo(h.no)} · {h.prot}</b>
                <span>{h.name}{h.room ? ', ' + h.room : ''}{h.apps.length ? ': ' + h.apps.join(', ') : ''}</span>
                {h.rcd && <small>Под {h.rcd}</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
