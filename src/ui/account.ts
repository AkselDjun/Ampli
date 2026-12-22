import { useSyncExternalStore } from 'react';
import { CLOUD_KEY } from '../store/cloudkey';

export const ACCOUNT_ON: boolean = !!import.meta.env.VITE_FIREBASE_API_KEY;
export const ACCOUNT_KEY = 'ampli-account';
export const CONSENT_KEY = 'ampli-account-consent';
export const CONSENT_VERSION = '2026-12-22-2';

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

export const readAccount = (): string => get(ACCOUNT_KEY);
export const saveAccount = (label: string): void => put(ACCOUNT_KEY, label);
export const hasConsent = (): boolean => get(CONSENT_KEY).startsWith(CONSENT_VERSION);
export const saveConsent = (at: number = Date.now()): void => put(CONSENT_KEY, CONSENT_VERSION + ' ' + new Date(at).toISOString());
export const clearConsent = (): void => put(CONSENT_KEY, '');

const subscribe = (f: () => void) => {
  window.addEventListener('storage', f);
  window.addEventListener('pageshow', f);
  return () => {
    window.removeEventListener('storage', f);
    window.removeEventListener('pageshow', f);
  };
};

export const useAccount = (): string => useSyncExternalStore(subscribe, readAccount, () => '');

export const cloudOn = (): boolean => ACCOUNT_ON && !!get(CLOUD_KEY);
export const useCloudOn = (): boolean => useSyncExternalStore(subscribe, cloudOn, () => false);
