import { useSyncExternalStore } from 'react';
import type { Box } from '../core/noticebox';
import { EMPTY_BOX, normBox } from '../core/noticebox';

export const NOTICES_KEY = 'ampli-notices';

const read = (): Box => {
  try {
    return normBox(JSON.parse(localStorage.getItem(NOTICES_KEY) ?? 'null'));
  } catch (e) {
    void e;
    return EMPTY_BOX;
  }
};

let cur: Box | null = null;
const subs = new Set<() => void>();
const emit = (): void => subs.forEach(f => f());

export const currentBox = (): Box => (cur ??= read());

export function editBox(f: (b: Box) => Box): void {
  const was = currentBox();
  const next = f(was);
  if (next === was) return;
  cur = next;
  try {
    localStorage.setItem(NOTICES_KEY, JSON.stringify(next));
  } catch (e) {
    void e;
  }
  emit();
}

export function forgetBox(): void {
  cur = null;
  emit();
}

const other = (e: StorageEvent): void => {
  if (e.key === NOTICES_KEY) forgetBox();
};

export function subscribeBox(f: () => void): () => void {
  if (!subs.size) window.addEventListener('storage', other);
  subs.add(f);
  return () => {
    subs.delete(f);
    if (!subs.size) window.removeEventListener('storage', other);
  };
}

export const useBox = (): Box => useSyncExternalStore(subscribeBox, currentBox);
