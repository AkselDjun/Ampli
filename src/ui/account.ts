import { useMemo, useSyncExternalStore } from 'react';

export interface AccountInfo {
  id?: string;
  email: string;
  name: string;
  phone: string;
}

export const ACCOUNT_ON: boolean = !!import.meta.env.VITE_FIREBASE_API_KEY;
export const ACCOUNT_KEY = 'ampli-account';
export const FILLED_KEY = 'ampli-account-filled';
export const CONSENT_KEY = 'ampli-account-consent';
export const CONSENT_VERSION = '2026-12-23-4';

const get = (key: string): string => {
  try {
    return localStorage.getItem(key) ?? '';
  } catch (e) {
    void e;
    return '';
  }
};

const put = (key: string, value: string): void => {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch (e) {
    void e;
  }
};

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

const parse = (raw: string): AccountInfo | null => {
  if (!raw) return null;
  try {
    const { id, email, name, phone } = JSON.parse(raw) as Partial<Record<keyof AccountInfo, unknown>>;
    return { id: text(id) || undefined, email: text(email), name: text(name), phone: text(phone) };
  } catch (e) {
    void e;
    return { email: raw, name: '', phone: '' };
  }
};

const raw = (): string => get(ACCOUNT_KEY);

export const readAccount = (): AccountInfo | null => parse(raw());

export function saveAccount(a: AccountInfo | null): void {
  const next = a ? JSON.stringify({ id: a.id, email: a.email, name: a.name, phone: a.phone }) : '';
  if (next === raw()) return;
  put(ACCOUNT_KEY, next);
  window.dispatchEvent(new Event('storage'));
}

export const hasConsent = (): boolean => get(CONSENT_KEY).startsWith(CONSENT_VERSION);
export const saveConsent = (at: number = Date.now()): void => put(CONSENT_KEY, CONSENT_VERSION + ' ' + new Date(at).toISOString());
export const clearConsent = (): void => put(CONSENT_KEY, '');

export function forgetAccount(): void {
  [CONSENT_KEY, FILLED_KEY].forEach(k => put(k, ''));
  saveAccount(null);
}

const subscribe = (f: () => void) => {
  window.addEventListener('storage', f);
  window.addEventListener('pageshow', f);
  return () => {
    window.removeEventListener('storage', f);
    window.removeEventListener('pageshow', f);
  };
};

export function useAccount(): AccountInfo | null {
  const now = useSyncExternalStore(subscribe, raw, () => '');
  return useMemo(() => parse(now), [now]);
}
