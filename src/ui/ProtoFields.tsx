import type { Project } from '../core/types';
import type { Action } from '../store/reducer';
import { localDay } from '../core/acts';
import { ymd } from '../core/format';
import { DATE_MIN, protoDateErr } from '../core/limits';
import { toolLabel } from '../core/profile';
import { useLib } from '../store/LibContext';
import { Err, errAttrs } from './common';
import { Field } from './kit';
import { useNow } from './now';

export function ProtoFields({ p, dispatch, open, onOpen }: { p: Project; dispatch: (x: Action) => void; open: boolean; onOpen: (open: boolean) => void }) {
  const { lib } = useLib();
  const today = localDay(useNow());
  const proto = p.proto ?? { date: '', device: '', by: '' };
  const dateErr = protoDateErr(proto.date, p.acts, today);
  const tools = [...new Set(lib.brand.tools.filter(t => t.name.trim()).map(toolLabel))];
  return (
    <details className="bd-help proto-d" open={open} onToggle={e => onOpen(e.currentTarget.open)}>
      <summary>Данные протокола{proto.date || proto.by || proto.device ? ': ' + [proto.date ? ymd(proto.date) : '', proto.by, proto.device].filter(Boolean).join(', ') : ''}</summary>
      <div className="meta-grid">
        <Field id="pDate" label="Дата замеров"><input id="pDate" type="date" min={p.acts?.start || DATE_MIN} max={today} {...errAttrs(dateErr, 'e-pDate')} value={proto.date} onChange={e => dispatch({ t: 'proto', field: 'date', value: e.target.value })} /><Err e={dateErr} id="e-pDate" /></Field>
        <Field id="pBy" label="Измерения выполнил"><input id="pBy" type="text" maxLength={80} autoComplete="off" value={proto.by} onChange={e => dispatch({ t: 'proto', field: 'by', value: e.target.value })} /></Field>
        <Field id="pDev" label="Прибор, номер, поверка" wide><input id="pDev" type="text" maxLength={120} autoComplete="off" list={tools.length ? 'pDevL' : undefined} value={proto.device} onChange={e => dispatch({ t: 'proto', field: 'device', value: e.target.value })} />{tools.length > 0 && <datalist id="pDevL">{tools.map(t => <option key={t} value={t} />)}</datalist>}</Field>
      </div>
    </details>
  );
}
