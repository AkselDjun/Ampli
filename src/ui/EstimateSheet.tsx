import type { Calc, Project } from '../core/types';
import type { Action } from '../store/reducer';
import { allRows } from '../core/boards';
import { Sheet } from './common';
import { Button } from './kit';
import { EstimateTab } from './report/EstimateTab';
import type { PrintMode } from './WorkSheet';
import '../styles/report.css';

export function EstimateSheet({
  open, onClose, p, a, still, onAdd, onPrint, onShop, onCompare, onReply, dispatch
}: {
  open: boolean;
  onClose: () => void;
  p: Project;
  a: Calc;
  still?: boolean;
  onAdd: () => void;
  dispatch: (x: Action) => void;
  onPrint: (m: PrintMode) => void;
  onShop: () => void;
  onCompare: () => void;
  onReply?: (id: string, n: number, text: string, signed: boolean) => void;
}) {
  const empty = !allRows(a).some(x => x.r.In);
  return (
    <Sheet open={open} onClose={onClose} title="Смета" tourId="estimate" kind="page" name="estimate" sub={p.name || 'Без названия'} footer={empty ? undefined : (
      <>
        <Button variant="primary" onClick={() => onPrint('report')}>Печать / PDF</Button>
      </>
    )}>
      <EstimateTab p={p} a={a} dispatch={dispatch} onShop={onShop} onCompare={onCompare} onPrint={onPrint} onReply={onReply} onAdd={onAdd} still={still} />
    </Sheet>
  );
}
