export type Tone = 'info' | 'ok' | 'bad';

export interface ToastMsg {
  id: number;
  text: string;
  tone: Tone;
  label?: string;
  run?: () => void;
  soft?: boolean;
}

const COVERED_MS = 1000;

let cur: ToastMsg | null = null;
let seq = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach(f => f());

export function toast(text: string, o: { tone?: Tone; label?: string; run?: () => void } = {}): void {
  seq += 1;
  cur = { id: seq, text, tone: o.tone ?? 'info', label: o.label, run: o.run };
  emit();
}

export const toastOk = (text: string): void => toast(text, { tone: 'ok' });
export const toastBad = (text: string): void => toast(text, { tone: 'bad' });
export const toastUndo = (text: string, undo: () => void): void => toast(text, { label: 'Отменить', run: undo });

export const toastBack = (text: string, back: () => void): void => toast(text, { tone: 'ok', label: 'Вернуть', run: back });

export function dismissToast(id?: number): void {
  if (!cur || (id !== undefined && cur.id !== id)) return;
  cur = null;
  emit();
}

export function subscribeToast(f: () => void): () => void {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}

const covered = (): boolean => document.querySelector('.sheet:not([hidden],[data-kind=page],[data-kind=panel])') !== null;

export function toastWhenFree(...a: Parameters<typeof toast>): void {
  if (!cur && covered()) {
    setTimeout(() => toastWhenFree(...a), COVERED_MS);
    return;
  }
  if (!cur) {
    toast(...a);
    if (cur) (cur as ToastMsg).soft = true;
    return;
  }
  const stop = subscribeToast(() => {
    if (cur) return;
    stop();
    queueMicrotask(() => toastWhenFree(...a));
  });
}

export function hideSoft(): void {
  const t = cur;
  if (!t?.soft || !covered()) return;
  dismissToast(t.id);
  toastWhenFree(t.text, { tone: t.tone, label: t.label, run: t.run });
}

export const currentToast = (): ToastMsg | null => cur;

export const toastLife = (t: ToastMsg): number => (t.run ? 10_000 : (t.tone === 'bad' ? 8000 : 5000));
