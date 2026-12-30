import type { Part, PartDev, PartDevKind, Sure } from '../../core/partdata';
import { DEV_IN } from '../../core/partdata';
import { bindDev, delDev, patchDev } from '../../core/partedit';
import { KIND_NAME, devName, lineNo } from '../../core/partpanel';
import { lineName } from '../../core/partcheck';
import { DoneFoot, Sheet } from '../common';
import { Button } from '../kit';
import { ActMenu, Picks } from './bits';
import type { EditPart } from './usePart';

const KINDS: readonly (readonly [PartDevKind, string])[] = (['mcb', 'rcbo', 'rcd', 'in', 'vr', 'spd'] as const).map(k => [k, KIND_NAME[k]] as const);
const SURE: readonly (readonly [Sure, string])[] = [['yes', 'Осмотрел'], ['maybe', 'Со слов'], ['no', 'Не знаю']];
const BLANK = '';

export function DevCard({ p, d, onEdit, onClose }: { p: Part; d: PartDev; onEdit: EditPart; onClose: () => void }) {
  const set = (v: Partial<PartDev>) => onEdit(q => patchDev(q, d.id, v));
  const own = d.kind === 'mcb' || d.kind === 'rcbo';
  const rated = d.kind !== 'vr' && d.kind !== 'spd' && d.kind !== 'other';
  const name = devName(d);
  const group = (id: string) => set({ lines: d.lines?.includes(id) ? d.lines.filter(x => x !== id) : [...(d.lines ?? []), id] });
  return (
    <Sheet open onClose={onClose} kind="panel" title="Аппарат" sub={name} footer={<DoneFoot onDone={onClose} />}>
      <div className="pw-card">
        <Picks label="Вид" value={d.kind} items={KINDS} onPick={kind => set({ kind, ...(kind === 'rcd' || kind === 'rcbo' ? { ma: d.ma ?? 30 } : { ma: undefined }), ...(kind === 'mcb' || kind === 'rcbo' ? {} : { line: undefined }) })} />
        {rated && <Picks<number> label="Номинал, А" value={d.In ?? 0} items={[...DEV_IN.map((n): readonly [number, string] => [n, String(n)]), [0, 'Не знаю']]} onPick={n => set({ In: n || undefined })} />}
        {rated && d.kind !== 'rcd' && <Picks<string> label="Кривая" value={d.curve ?? BLANK} items={[['B', 'B'], ['C', 'C'], ['D', 'D'], [BLANK, 'Не знаю']]} onPick={c => set({ curve: c === 'B' || c === 'C' || c === 'D' ? c : undefined })} />}
        {(d.kind === 'rcd' || d.kind === 'rcbo') && <Picks<number> label="Утечка, мА" value={d.ma ?? 30} items={[[10, '10'], [30, '30'], [100, '100'], [300, '300']]} onPick={ma => set({ ma })} />}
        <Picks label="Откуда знаете" value={d.sure} items={SURE} onPick={sure => set({ sure })} />
        {own && (
          <div className="pw-f" role="group" aria-label="Какая линия">
            <span className="lbl" aria-hidden="true">Какая линия</span>
            <div className="pw-picks">
              {p.lines.map(l => <button key={l.id} type="button" className="chip pw-pick" aria-pressed={d.line === l.id} onClick={() => onEdit(q => bindDev(q, d.id, l.id))}><span className="num">{lineNo(p, l.id)}</span> {lineName(l)}</button>)}
              <button type="button" className="chip pw-pick" aria-pressed={!d.line} onClick={() => onEdit(q => bindDev(q, d.id, undefined))}>Не знаю</button>
            </div>
          </div>
        )}
        {d.kind === 'rcd' && p.lines.length > 0 && (
          <div className="pw-f" role="group" aria-label="Какие линии защищает">
            <span className="lbl" aria-hidden="true">Какие линии защищает</span>
            <div className="pw-picks">
              {p.lines.map(l => <button key={l.id} type="button" className="chip pw-pick" aria-pressed={!!d.lines?.includes(l.id)} onClick={() => group(l.id)}><span className="num">{lineNo(p, l.id)}</span> {lineName(l)}</button>)}
            </div>
          </div>
        )}
        <div className="pw-line-act">
          <span className="lbl">Что делаем с аппаратом</span>
          <ActMenu act={d.act} acts={d.act === 'new' ? ['new', 'keep'] : ['keep', 'swap', 'off']} of={name} onPick={a => { if (a !== 'move') set({ act: a }); }} />
        </div>
        <Button variant="danger" onClick={() => { onClose(); onEdit(q => delDev(q, d.id), 'Аппарат удалён: ' + name); }}>Удалить аппарат</Button>
      </div>
    </Sheet>
  );
}
