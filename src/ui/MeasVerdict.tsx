import type { LineResult } from '../core/types';
import { MEAS_FIELDS, measFit, measLimit } from '../core/measfit';
import type { MeasField } from '../core/measfit';

const NAME: Record<MeasField, string> = { zs: 'Петля, Ом', ins: 'Изоляция, МОм', leak: 'Ток утечки, мА', rcd: 'Время УЗО, мс' };

export function MeasVerdict({ r }: { r: LineResult }) {
  const bad = MEAS_FIELDS.filter(f => measFit(r, f) === false);
  if (!bad.length) return null;
  return (
    <p className="meas-bad" role="status">
      <b>Не в норме.</b> {bad.map(f => NAME[f] + ': нужно ' + measLimit(r, f)).join('. ')}
    </p>
  );
}
