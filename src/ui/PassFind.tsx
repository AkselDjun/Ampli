import { useId, useMemo, useState } from 'react';
import type { Calc } from '../core/types';
import { findGroups, panelMap } from '../core/passfind';
import { plural } from '../core/format';
import '../styles/client.css';

const docNo = (no: string): string => (/^\d+$/.test(no) ? 'Г' + Number(no) : no);

export function PassFind({ a }: { a: Calc }) {
  const id = useId();
  const [q, setQ] = useState('');
  const hits = useMemo(() => findGroups(a, q), [a, q]);
  const map = useMemo(() => panelMap(a), [a]);
  const on = new Set(hits.map(h => h.lid));
  const zones = new Set(hits.filter(h => h.rcd).map(h => h.room));
  const go = (no: string) => {
    const el = document.getElementById('pp-g' + Number(no));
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
      <div className="pp-map" role="img" aria-label={hits.length ? 'Щиток, подсвечены найденные автоматы' : 'Щиток'}>
        {map.map((row, i) => (
          <div className="pp-row" key={i}>
            {row.map((c, j) => (
              <span key={j} className={'pp-cell' + (c.lid && on.has(c.lid) ? ' hit' : '') + (c.kind === 'uzo' && c.zone && zones.has(c.zone) ? ' up' : '')} style={{ flexGrow: c.mod }}>{docNo(c.label)}</span>
            ))}
          </div>
        ))}
      </div>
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
