export type GuardKind = 'pass' | 'verify' | 'reset';

export const TRIES_KEY = 'ampli-account-tries';
export const FREE_TRIES: Record<GuardKind, number> = { pass: 4, verify: 0, reset: 0 };
export const WAIT_MS: Record<GuardKind, number> = { pass: 30_000, verify: 60_000, reset: 60_000 };
export const WAIT_MAX_MS = 15 * 60_000;
export const FORGET_MS = 30 * 60_000;

interface Slot {
  n: number;
  at: number;
  till: number;
}

const FRESH: Slot = { n: 0, at: 0, till: 0 };
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);

const slots = (): Record<string, Slot> => {
  try {
    const o = JSON.parse(localStorage.getItem(TRIES_KEY) ?? '{}') as Record<string, Partial<Slot> | null> | null;
    return Object.fromEntries((['pass', 'verify', 'reset'] as const).map(k => [k, { n: num(o?.[k]?.n), at: num(o?.[k]?.at), till: num(o?.[k]?.till) }]));
  } catch (e) {
    void e;
    return {};
  }
};

const subs = new Set<() => void>();

export function watchTries(f: () => void): () => void {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}

const read = (kind: GuardKind, now: number): Slot => {
  const s = slots()[kind] ?? FRESH;
  return now < s.at || now - s.at > FORGET_MS ? FRESH : s;
};

const write = (kind: GuardKind, s: Slot): void => {
  try {
    localStorage.setItem(TRIES_KEY, JSON.stringify({ ...slots(), [kind]: s }));
  } catch (e) {
    void e;
  }
  subs.forEach(f => f());
};

export const waitLeft = (kind: GuardKind, now = Date.now()): number => Math.min(WAIT_MAX_MS, Math.max(0, read(kind, now).till - now));

export function countTry(kind: GuardKind, now = Date.now(), refused = false): number {
  const n = Math.max(read(kind, now).n + 1, refused ? FREE_TRIES[kind] + 2 : 0);
  const over = n - FREE_TRIES[kind];
  const wait = over > 0 ? Math.min(WAIT_MAX_MS, WAIT_MS[kind] * 2 ** (over - 1)) : 0;
  write(kind, { n, at: now, till: now + wait });
  return wait;
}

export const clearTries = (kind: GuardKind): void => write(kind, FRESH);

export const clock = (ms: number): string => {
  const s = Math.ceil(ms / 1000);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};
