import { memo } from 'react';
import type { Calc } from '../core/types';
import { checksOf, checksState } from '../core/checks';
import { groupNo } from '../core/format';
import type { CheckFix } from '../core/checks';
import { IconAlert, IconDone } from './Icons';
import { usePop } from './pop';
import { Button } from './kit';

export const FIX_LABEL: Record<CheckFix, string> = { phase3: 'Включить 3 фазы', phase1: 'Перейти на 1 фазу', net: 'Параметры сети' };

export const Checks = memo(function Checks({ a, onGroup, onFix }: { a: Calc; onGroup: (id: string) => void; onFix: (f: CheckFix) => void }) {
  const { open, setOpen, ref } = usePop<HTMLDivElement>();
  const list = checksOf(a);
  if (!list.length) return null;
  const st = checksState(list);
  const noOf = (id: string): string => groupNo(a.rows.findIndex(x => x.l.id === id));
  return (
    <div className={'chk-w' + (open ? ' open' : '')} ref={ref}>
      <button className={'chk-b st-' + st.k} type="button" aria-expanded={open} aria-controls="chk-pop" data-tip={open ? undefined : 'Проверки по нормам: ' + st.text.toLowerCase()} onClick={() => setOpen(!open)}>
        <span className="vh">{'Проверки по нормам: ' + st.text + '. '}</span>
        <span className="lbl">Нормы</span>
        <b>{st.k === 'ok' ? <IconDone /> : <IconAlert />}{st.n > 0 && <em className="chk-n">{st.n}</em>}</b>
      </button>
      {open && (
        <section className="tot-pop chk-pop" id="chk-pop" aria-label="Проверки по нормам">
          <div className="tp-head">
            <h2>Проверки по нормам</h2>
            <span className={'pill ' + st.k}>{st.text}</span>
          </div>
          <ul className="chk">
            {list.map((x, i) => (
              <li key={i} className={x.k}>
                <span>{x.t}</span>
                {(x.groups?.length || x.fix) && (
                  <span className="chk-act">
                    {x.groups?.map(id => (
                      <button key={id} type="button" className="chk-g" aria-label={'Открыть группу ' + noOf(id)} onClick={() => { setOpen(false); onGroup(id); }}>{noOf(id)}</button>
                    ))}
                    {x.fix && <Button size="sm" variant="tonal" onClick={() => { setOpen(false); onFix(x.fix as CheckFix); }}>{FIX_LABEL[x.fix]}</Button>}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
});
