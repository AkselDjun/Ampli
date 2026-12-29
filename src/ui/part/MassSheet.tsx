import { useMemo, useState } from 'react';
import type { Part } from '../../core/partdata';
import type { MassAct } from '../../core/partedit';
import { NO_ROOM, massPlan } from '../../core/partedit';
import { Sheet } from '../common';
import { Button, cx } from '../kit';
import type { EditPart } from './usePart';

const WHAT: readonly { id: MassAct; title: string; sub: string; done: string }[] = [
  { id: 'swap', title: 'Заменить всё', sub: 'Старые линии и точки снять, на их место новые', done: 'всё на замену' },
  { id: 'off', title: 'Снять всё', sub: 'Линии и точки убрать и не восстанавливать', done: 'всё на демонтаж' },
  { id: 'rest', title: 'Остальное не трогать', sub: 'Всё в других помещениях остаётся как есть', done: 'остальное остаётся' }
];

export function MassSheet({ p, zone, first, onEdit, onClose }: { p: Part; zone: string; first?: MassAct; onEdit: EditPart; onClose: () => void }) {
  const [what, setWhat] = useState<MassAct>(first ?? 'swap');
  const plan = useMemo(() => massPlan(p, zone, what), [p, zone, what]);
  const name = zone || NO_ROOM;
  const at = WHAT.find(x => x.id === what) ?? WHAT[0];
  const run = () => {
    onEdit(q => massPlan(q, zone, what).next, name + ': ' + at.done);
    onClose();
  };
  return (
    <Sheet open onClose={onClose} kind="dialog" title={name + ': что делаем'} footer={<Button variant="primary" className="pw-wide" disabled={!plan.changes.length} onClick={run}>{at.title}</Button>}>
      <div className="pw-card">
        <div className="pw-mass" role="radiogroup" aria-label="Действие для всего помещения">
          {WHAT.map(x => (
            <label key={x.id} className="pw-big">
              <input type="radio" name="pwMass" checked={x.id === what} onChange={() => setWhat(x.id)} />
              <span><b>{x.title}</b><small>{x.sub}</small></span>
            </label>
          ))}
        </div>
        <div className={cx('pw-diff', !plan.changes.length && 'none')} role="status">
          <b>{plan.changes.length ? 'Изменится' : 'Менять нечего'}</b>
          {plan.changes.length > 0 && <span>{plan.changes.join('. ')}</span>}
          {plan.warns.map(w => <p key={w}>{w}</p>)}
        </div>
        <p className="muted">Каждую линию и точку можно потом поменять отдельно.</p>
      </div>
    </Sheet>
  );
}
