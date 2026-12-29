import { useState } from 'react';
import type { Part } from '../../core/partdata';
import type { PanelSlot, SlotPair } from '../../core/partpanel';
import { KIND_NAME, slotPairs } from '../../core/partpanel';
import { Empty } from '../fields';
import { ActTag } from './bits';
import { Slot, slotTitle } from './Rail';

function Side({ pairs, of }: { pairs: readonly SlotPair[]; of: 'was' | 'now' }) {
  return (
    <div className="pw-rail" data-side={of}>
      {pairs.map(q => {
        const s: PanelSlot | undefined = q[of];
        return <div key={q.key} className="pw-slot" data-act={s?.act} style={{ gridColumn: 'span ' + Math.min(12, q.mod) }}>{s ? <div style={{ width: (100 * s.mod) / q.mod + '%' }}><Slot s={s} /></div> : <span className="pw-gap" />}</div>;
      })}
    </div>
  );
}

export function Compare({ p }: { p: Part }) {
  const [at, setAt] = useState(50);
  const [only, setOnly] = useState(false);
  const all = slotPairs(p);
  const diff = all.filter(q => q.act !== 'keep');
  const pairs = only ? diff : all;
  if (!all.length) return <Empty>Сначала впишите, что стоит в щитке сейчас.</Empty>;
  return (
    <div className="pw-cmp">
      {diff.length > 0 && <label className="pw-tick"><input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} /><span>Только изменения</span></label>}
      <div className="pw-cmp-v" aria-hidden="true" style={{ '--at': at + '%' } as React.CSSProperties}>
        <Side pairs={pairs} of="now" />
        <Side pairs={pairs} of="was" />
        <span className="pw-cmp-l" />
      </div>
      <div className="pw-cmp-r">
        <span aria-hidden="true">Было</span>
        <input type="range" min={0} max={100} step={5} value={at} aria-label="Граница между «Было» и «Стало»" aria-valuetext={at === 0 ? 'Видно, что станет' : at === 100 ? 'Видно, что было' : 'Слева было, справа станет'} onChange={e => setAt(Number(e.target.value))} />
        <span aria-hidden="true">Стало</span>
      </div>
      {diff.length ? (
        <ul className="pw-diffs" aria-label="Изменения в щитке">
          {diff.map(q => <li key={q.key}><ActTag act={q.act} /><span>{q.was && q.now ? slotTitle({ ...q.was, act: 'keep' }).replace(', остаётся', '') + '. Станет: ' + KIND_NAME[q.now.kind].toLowerCase() + ' ' + q.now.label : slotTitle(q.now ?? (q.was as PanelSlot))}</span></li>)}
        </ul>
      ) : <p className="muted">Щиток не меняется.</p>}
    </div>
  );
}
