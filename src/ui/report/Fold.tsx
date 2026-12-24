import type { ReactNode } from 'react';

export function Fold({ on, title, n, value, open, children }: { on: boolean; title: string; n?: number; value?: ReactNode; open?: boolean; children: ReactNode }) {
  if (!on) return children;
  return (
    <details className="box est-f" open={open || undefined}>
      <summary>
        <h3>{title}{n !== undefined && <span className="sec-n"> {n}</span>}</h3>
        {value !== undefined && <span className="est-f-v">{value}</span>}
      </summary>
      <div className="est-f-b">{children}</div>
    </details>
  );
}
