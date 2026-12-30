import { useState } from 'react';
import { fieldErr } from '../core/limits';
import { Err, errAttrs } from './common';
import { MoneyInput } from './kit';
import '../styles/price.css';

const bare = (t: string): string => t.replace(/[\s\u00a0\u202f]/g, '');

export function PriceInput({ label, value, kind, errId, placeholder, onCommit }: { label: string; value: number | undefined; kind: 'price' | 'rate'; errId: string; placeholder?: string; onCommit: (v: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value === undefined ? '' : String(value).replace('.', ','));
  const e = fieldErr(kind, bare(shown));
  return (
    <>
      <MoneyInput
        className={!e && (shown || placeholder) ? 'calm' : undefined}
        aria-label={label}
        {...errAttrs(e, errId)}
        value={shown}
        placeholder={placeholder}
        onChange={ev => {
          const t = ev.target.value;
          setText(t);
          if (!fieldErr(kind, bare(t))) onCommit(bare(t));
        }}
        onBlur={() => { if (!e) setText(null); }}
      />
      <Err e={e} id={errId} />
    </>
  );
}
