import { useId, useMemo, useState } from 'react';
import type { Calc } from '../core/types';
import type { NormCard } from '../core/normcards';
import { cardGroups, findCards, NORM_CARDS, NORM_DOCS, sourceText } from '../core/normcards';
import { plural } from '../core/format';
import { Sheet } from './common';
import { Button, Pill } from './kit';
import { useOnline } from './online';
import '../styles/norms.css';

const OFFLINE = '. Нет интернета, документ откроется, когда появится связь';

function Card({ c, a, open, onGroup }: { c: NormCard; a: Calc; open: boolean; onGroup: (id: string) => void }) {
  const online = useOnline();
  const doc = NORM_DOCS[c.doc];
  const groups = cardGroups(c, a);
  return (
    <li>
      <details className="nq-c" open={open}>
        <summary><span className="nq-q">{c.q}</span><span className="nq-src">{sourceText(c)}</span></summary>
        <div className="nq-b">
          <p className="nq-a">{c.a}</p>
          {c.note && <p className="muted nq-n">{c.note}</p>}
          <p className="nq-ch"><Pill tone="ok">Сверено по тексту {c.checked}</Pill></p>
          <p className="muted nq-n"><a href={doc.url} target="_blank" rel="noopener noreferrer">Открыть {doc.name} на {doc.site}</a>, {doc.edition}{!online && OFFLINE}</p>
          {groups.length > 0 && (
            <div className="nq-g" role="group" aria-label="Группы проекта по этому вопросу">
              <span className="muted">В проекте</span>
              {groups.map(g => <button key={g.id} type="button" className="chip" onClick={() => onGroup(g.id)}><span className="mono">{g.no}</span> {g.name}</button>)}
            </div>
          )}
        </div>
      </details>
    </li>
  );
}

export function NormSheet({ open, onClose, a, onGroup }: { open: boolean; onClose: () => void; a: Calc; onGroup: (id: string) => void }) {
  const id = useId();
  const online = useOnline();
  const [q, setQ] = useState('');
  const { exact, near } = useMemo(() => findCards(q), [q]);
  const typed = q.trim() !== '';
  const list = exact.length ? exact : near;
  return (
    <Sheet open={open} onClose={onClose} title="Вопрос по нормам" kind="dialog" footer={<><span className="foot-st" /><Button onClick={onClose}>Готово</Button></>}>
      <div className="nq">
        <label className="f" htmlFor={id}>
          <span className="lbl">Слова из вопроса или номер пункта</span>
          <input id={id} type="search" value={q} maxLength={120} autoComplete="off" placeholder="Например, розетка в ванной" onChange={e => setQ(e.target.value)} />
        </label>
        <p className="nq-st" role="status">
          {!typed ? 'Ответов: ' + NORM_CARDS.length : exact.length ? 'Найдено: ' + exact.length + ' ' + plural(exact.length, ['ответ', 'ответа', 'ответов']) : 'Проверенного ответа нет.' + (near.length ? ' Похожие вопросы:' : ' Поищите в тексте документа.')}
        </p>
        {list.length > 0 && <ul className="nq-l" key={q}>{list.map((c, i) => <Card key={c.id} c={c} a={a} open={typed && exact.length > 0 && i === 0} onGroup={onGroup} />)}</ul>}
        {typed && !list.length && (
          <ul className="nq-d">{(['sn', 'tkp'] as const).map(k => <li key={k}><a href={NORM_DOCS[k].url} target="_blank" rel="noopener noreferrer">{NORM_DOCS[k].name} на {NORM_DOCS[k].site}</a><span className="muted">, {NORM_DOCS[k].edition}{!online && OFFLINE}</span></li>)}</ul>
        )}
        <p className="muted nq-n">Это краткое изложение пунктов, а не текст нормы. Перед спором с инспектором откройте документ и проверьте действующую редакцию.</p>
      </div>
    </Sheet>
  );
}
