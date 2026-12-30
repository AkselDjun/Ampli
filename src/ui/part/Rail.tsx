import type { Device } from '../../core/types';
import type { PartDevKind } from '../../core/partdata';
import type { PanelSlot } from '../../core/partpanel';
import { KIND_NAME, devName } from '../../core/partpanel';
import { lineName } from '../../core/partcheck';
import { DevFace } from '../DevFace';
import { ACT } from './bits';
import '../../styles/part.css';

const FACE: Record<PartDevKind, Device['kind']> = { in: 'in', rcd: 'rcd', mcb: 'mcb', rcbo: 'mcb', vr: 'vr', spd: 'spd', other: 'mcb' };

export const slotTitle = (s: PanelSlot): string => {
  const what = s.dev && (s.act === 'keep' || s.act === 'off') ? devName(s.dev) : KIND_NAME[s.kind] + ' ' + s.label;
  return [what, s.line ? 'линия ' + s.no + ' ' + lineName(s.line) : s.kind === 'mcb' || s.kind === 'rcbo' ? 'линия неизвестна' : '', ACT[s.act].name.toLowerCase(), s.draft ? 'номинал не проверен' : ''].filter(Boolean).join(', ');
};

export function Slot({ s, dead = false }: { s: PanelSlot; dead?: boolean }) {
  return (
    <>
      <span className="pw-face"><DevFace d={{ kind: FACE[s.kind], mod: s.mod, label: s.label, sub: s.sub, title: '', ...(s.dev?.ma ? { ma: s.dev.ma } : {}) }} sub={s.sub} dead={dead} /></span>
      <span className="pw-tagl num" aria-hidden="true">{s.act !== 'keep' && <i>{ACT[s.act].sign}</i>}{s.no || (s.kind === 'mcb' || s.kind === 'rcbo' ? '?' : '')}</span>
    </>
  );
}

export function Rail({ slots, label, onOpen, hot, dead }: { slots: readonly PanelSlot[]; label: string; onOpen?: (s: PanelSlot) => void; hot?: ReadonlySet<string>; dead?: ReadonlySet<string> }) {
  return (
    <ul className="pw-rail" aria-label={label}>
      {slots.map(s => {
        const off = dead?.has(s.key) ?? false;
        const on = hot?.has(s.key) ?? false;
        const title = slotTitle(s) + (off ? ', отключён' : '') + (on ? ', нужен на этом шаге' : '');
        return (
          <li key={s.key} className="pw-slot" data-act={s.act} data-off={off || undefined} data-hot={on || undefined} style={{ gridColumn: 'span ' + Math.min(12, s.mod) }}>
            {onOpen ? <button type="button" aria-label={title} onClick={() => onOpen(s)}><Slot s={s} dead={off} /></button> : <div><Slot s={s} dead={off} /><span className="vh">{title}</span></div>}
          </li>
        );
      })}
    </ul>
  );
}
