import type { CSSProperties } from 'react';
import type { Device } from '../core/types';
import { DevFace } from '../ui/DevFace';

interface Item { kind: Device['kind']; mod: number; label: string; sub?: string; name: string; ty?: string; icu?: number }

const RAIL: Item[] = [
  { kind: 'in', mod: 2, label: 'C40', sub: '2P', name: 'Ввод', icu: 6 },
  { kind: 'vr', mod: 2, label: 'РН', name: 'Реле' },
  { kind: 'uzo', mod: 2, label: '40 А', sub: '30мА', name: 'УЗО', ty: 'A' },
  { kind: 'mcb', mod: 1, label: 'B10', name: 'Свет', icu: 6 },
  { kind: 'mcb', mod: 1, label: 'B10', name: 'Свет', icu: 6 }
];

export function PanelArt({ live }: { live: boolean }) {
  return (
    <div className="ac-art" aria-hidden="true">
      <div className="ac-box">
        <div className="ac-rail">
          {RAIL.map((d, i) => (
            <span key={i} style={{ '--n': d.mod, '--i': i } as CSSProperties}>
              <DevFace d={{ kind: d.kind, mod: d.mod, label: d.label, sub: d.sub ?? '', title: d.name }} sub={d.sub ?? ''} dead={!live} ty={d.ty} icu={d.icu} />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
