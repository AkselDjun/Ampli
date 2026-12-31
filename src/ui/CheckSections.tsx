import type { ReactNode } from 'react';
import { checkGroups } from '../core/checklist';

export function CheckSections({ checks, three, onCheck, scope = 'wk-g', children }: { checks: Record<string, boolean>; three: boolean; onCheck: (id: string, on: boolean) => void; scope?: string; children?: ReactNode }) {
  return (
    <div className="wk-ck">
      {checkGroups(checks, three).map(g => (
        <section key={g.id} className="box wk-sec" aria-labelledby={scope + '-' + g.id}>
          <div className="wk-sec-h">
            <h3 id={scope + '-' + g.id}>{g.title}</h3>
            <span className={'pill ' + (g.done === g.items.length ? 'ok' : 'none')}>{g.done}/{g.items.length}</span>
          </div>
          <ul className="ck">
            {g.items.map(it => (
              <li key={it.id} className={checks[it.id] ? 'on' : undefined} data-check={it.id}>
                <label>
                  <input type="checkbox" checked={!!checks[it.id]} onChange={e => onCheck(it.id, e.target.checked)} />
                  <span className="ck-t">
                    <b>{it.title}</b>
                    <small>{it.hint}</small>
                    {it.norm && <span className="ck-n">{it.norm}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {children}
    </div>
  );
}
