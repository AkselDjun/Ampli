import type { CSSProperties } from 'react';
import type { Device } from '../core/types';
import { DevFace } from '../ui/DevFace';

interface Item { kind: Device['kind']; mod: number; label: string; sub?: string; name: string; ty?: string; icu?: number }

const RAILS: Item[][] = [
  [
    { kind: 'in', mod: 2, label: 'C40', sub: '2P', name: 'Ввод', icu: 6 },
    { kind: 'vr', mod: 2, label: 'РН', name: 'Реле' },
    { kind: 'uzo', mod: 2, label: '40 А', sub: '30мА', name: 'УЗО', ty: 'A' },
    { kind: 'mcb', mod: 1, label: 'B10', name: 'Свет', icu: 6 },
    { kind: 'mcb', mod: 1, label: 'B10', name: 'Свет', icu: 6 }
  ],
  [
    { kind: 'uzo', mod: 2, label: '40 А', sub: '30мА', name: 'УЗО', ty: 'A' },
    { kind: 'mcb', mod: 1, label: 'C16', name: 'Зал', icu: 6 },
    { kind: 'mcb', mod: 1, label: 'C16', name: 'Кухня', icu: 6 },
    { kind: 'mcb', mod: 1, label: 'C16', name: 'Мойка', icu: 6 },
    { kind: 'mcb', mod: 1, label: 'C20', name: 'Духовка', icu: 6 },
    { kind: 'rcd', mod: 2, label: 'C16', sub: '10мА', name: 'Ванная', ty: 'A', icu: 6 }
  ]
];

export function PanelArt({ live }: { live: boolean }) {
  return (
    <div className="ac-art" aria-hidden="true">
      <div className="ac-box">
        {RAILS.map((row, r) => (
          <div className="ac-rail" key={r}>
            {row.map((d, i) => (
              <span key={i} style={{ '--n': d.mod, '--i': r * RAILS[0].length + i } as CSSProperties}>
                <DevFace d={{ kind: d.kind, mod: d.mod, label: d.label, sub: d.sub ?? '', title: d.name }} sub={d.sub ?? ''} dead={!live} ty={d.ty} icu={d.icu} />
                <i>{d.name}</i>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
