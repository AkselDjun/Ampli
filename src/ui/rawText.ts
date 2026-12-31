import { useState } from 'react';
import { numIn, pn } from '../core/format';
import { BOUNDS, isNumText } from '../core/limits';
import type { Bound, BoundKey } from '../core/limits';

const blank = (v: unknown): boolean => String(v ?? '').trim() === '';

export function isWrong(text: string, key: BoundKey, cap: number): boolean {
  if (blank(text)) return false;
  const x = pn(text, NaN);
  const b: Bound = BOUNDS[key];
  return !isNumText(text) || x < 0 || x > cap || (!!b.int && !Number.isInteger(x));
}

export function useRawText(): {
  shown: (id: string, value: unknown) => string;
  typed: (id: string, text: string, key: BoundKey, cap: number, put: (v: string) => void) => void;
} {
  const [raw, setRaw] = useState<Record<string, string>>({});
  return {
    shown: (id, value) => (blank(value) ? raw[id] ?? '' : numIn(value)),
    typed: (id, text, key, cap, put) => {
      const t = text.replace(/\s/g, '');
      const wrong = isWrong(t, key, cap);
      setRaw(r => ({ ...r, [id]: wrong ? text : '' }));
      put(wrong ? '' : t);
    }
  };
}
