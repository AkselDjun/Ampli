import { useState } from 'react';
import { createPortal } from 'react-dom';
import { GUARD_TITLE, TIER_TITLE, dealProtection } from '../../core/deal';
import type { Project } from '../../core/types';
import type { Action } from '../../store/reducer';
import { Button } from '../kit';
import { Sheet } from '../common';
import { toastOk } from '../toast';

export function DealClear({ p, dispatch }: { p: Project; dispatch: (x: Action) => void }) {
  const [ask, setAsk] = useState(false);
  const { list, sure } = dealProtection(p);
  const names = list.map(g => GUARD_TITLE[g]).join(', ');
  const clear = (drop: boolean) => {
    dispatch({ t: 'dealClear', drop });
    setAsk(false);
    toastOk(!list.length ? 'Согласование снято' : drop ? 'Согласование снято, защита убрана' : 'Согласование снято, защита осталась');
  };
  return (
    <>
      <Button size="sm" variant="quiet" onClick={() => (list.length ? setAsk(true) : clear(false))}>Снять согласование</Button>
      {createPortal(
        <Sheet open={ask} onClose={() => setAsk(false)} title="Снять согласование?" kind="dialog" footer={(
          <>
            <Button onClick={() => clear(true)}>Убрать защиту</Button>
            <Button variant="primary" onClick={() => clear(false)}>Оставить защиту</Button>
          </>
        )}>
          {p.deal && (
            <div className="deal-ask">
              <p>{sure ? 'Вариант «' + TIER_TITLE[p.deal.tier] + '» добавил в проект защиту: ' + names + '.' : 'В вариант «' + TIER_TITLE[p.deal.tier] + '» входит защита: ' + names + '. Она могла быть в проекте и до согласования.'}</p>
              <p>Если её убрать, изменятся щиток, спецификация и сумма сметы.</p>
              {p.deal.drop.length > 0 && <p>Позиции, которые убрал клиент, вернутся в смету в любом случае.</p>}
            </div>
          )}
        </Sheet>,
        document.body
      )}
    </>
  );
}
