import { useId, useState } from 'react';
import type { Calc } from '../core/types';
import { devName, devNo, findDevs } from '../core/panelcard';
import { plural } from '../core/format';
import '../styles/devfinder.css';

const HITS = 6;

export function DevFinder({ a, onPick, lines = false }: { a: Calc; onPick: (i: number) => void; lines?: boolean }) {
  const id = useId();
  const [q, setQ] = useState('');
  const hits = findDevs(a, q).filter(i => !lines || a.devs[i].lid);
  const go = (i: number) => {
    onPick(i);
    setQ('');
  };
  return (
    <div className="pv-find">
      <label className="vh" htmlFor={id}>{lines ? 'Найти группу' : 'Найти линию или аппарат'}</label>
      <input id={id} type="search" value={q} maxLength={60} autoComplete="off" placeholder="Найти: кухня, чайник, 05" onChange={e => setQ(e.target.value)} onKeyDown={e => {
        if (e.key === 'Enter' && hits.length) {
          e.preventDefault();
          go(hits[0]);
        } else if (e.key === 'Escape' && q) {
          e.stopPropagation();
          setQ('');
        }
      }} />
      <p className="vh" role="status">{q.trim() ? (hits.length ? 'Найдено: ' + hits.length + ' ' + plural(hits.length, lines ? ['группа', 'группы', 'групп'] : ['аппарат', 'аппарата', 'аппаратов']) : 'Ничего не нашлось') : ''}</p>
      {q.trim() && (
        <div className="pv-hits">
          {hits.length ? (
            <ul aria-label={lines ? 'Найденные группы' : 'Найденные аппараты'}>
              {hits.slice(0, HITS).map(i => (
                <li key={i}><button type="button" onClick={() => go(i)}><b className="mono">{devNo(a, i) || a.devs[i].label}</b><span>{devName(a, i)}</span>{devNo(a, i) && <small className="mono">{a.devs[i].label}</small>}</button></li>
              ))}
              {hits.length > HITS && <li className="pv-more">{'Ещё ' + (hits.length - HITS) + '. Уточните запрос'}</li>}
            </ul>
          ) : <p>Ничего не нашлось. Попробуйте помещение, прибор или номер группы.</p>}
        </div>
      )}
    </div>
  );
}
