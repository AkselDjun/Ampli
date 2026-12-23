import type { Calc, Line } from '../core/types';
import { plural } from '../core/format';
import { MAIN_PANEL, boardLines, boardName, hasBoards } from '../core/boards';

export function PanelPick({ lines, a, cur, onPick }: { lines: Line[]; a: Calc; cur: string; onPick: (id: string) => void }) {
  if (!hasBoards(lines)) return null;
  const bad = (rows: Calc['rows'] | undefined): boolean => !!rows?.some(x => !x.r.empty && x.r.status === 'bad');
  const items = [
    { id: '', name: MAIN_PANEL, bad: bad(a.rows) },
    ...lines.filter(l => l.feed).map(l => ({ id: l.id, name: boardName(l), bad: bad(a.subs?.find(s => s.l.id === l.id)?.a.rows) }))
  ];
  return (
    <div className="pnls" role="group" aria-label="Щитки проекта">
      {items.map(x => {
        const n = boardLines(lines, x.id).length;
        return (
          <button key={x.id} type="button" className="chip" aria-pressed={x.id === cur} onClick={() => onPick(x.id)}>
            {x.name} <b className="mono">{n}</b><span className="vh"> {plural(n, ['группа', 'группы', 'групп'])}{x.bad ? ', есть нарушения' : ''}</span>
            {x.bad && <i className="pnl-bad" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
