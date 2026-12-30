import { useRef } from 'react';
import type { ReactNode } from 'react';

export function ShotButton({ className, label, busy, disabled, multiple, testId, children, onFiles }: { className: string; label?: string; busy?: boolean; disabled?: boolean; multiple?: boolean; testId: string; children: ReactNode; onFiles: (f: FileList | null) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} aria-label={label} aria-busy={busy || undefined} disabled={disabled} onClick={() => { if (!busy) input.current?.click(); }}>{children}</button>
      <input ref={input} className="pj-file" type="file" accept="image/*" multiple={multiple} tabIndex={-1} aria-hidden="true" data-testid={testId} onChange={e => { const el = e.target; void onFiles(el.files).then(() => { el.value = ''; }); }} />
    </>
  );
}
