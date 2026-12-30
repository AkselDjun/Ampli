import type { ReactNode } from 'react';
import '../../styles/fold.css';

export function Fold({ on, id, title, n, value, open, onOpen, children }: { on: boolean; id?: string; title: string; n?: number; value?: ReactNode; open?: boolean; onOpen?: (v: boolean) => void; children: ReactNode }) {
  if (!on) return children;
  return (
    <details id={id} className="box est-f" open={open || undefined} onToggle={onOpen && (e => onOpen(e.currentTarget.open))}>
      <summary>
        <h3>{title}{n !== undefined && <span className="sec-n"> {n}</span>}</h3>
        {value !== undefined && <span className="est-f-v">{value}</span>}
      </summary>
      <div className="est-f-b">{children}</div>
    </details>
  );
}
