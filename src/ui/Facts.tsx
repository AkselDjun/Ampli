import type { ReactNode } from 'react';
import '../styles/facts.css';

export function Facts({ items }: { items: [string, ReactNode, boolean?][] }) {
  return (
    <dl className="rep-facts">
      {items.map(([k, v, muted]) => <div key={k}><dt>{k}</dt><dd className={muted ? 'muted' : undefined}>{v}</dd></div>)}
    </dl>
  );
}
