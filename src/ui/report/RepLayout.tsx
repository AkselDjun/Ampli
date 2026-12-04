import type { ReactNode } from 'react';

export function RepLayout({ side, children, className }: { side: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={'rep-grid' + (className ? ' ' + className : '')}>
      <aside className="rep-side">{side}</aside>
      <div className="rep-main">{children}</div>
    </div>
  );
}
