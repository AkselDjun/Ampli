import { useSyncExternalStore } from 'react';
import type { CloudState } from '../core/cloudtypes';
import { normCloud } from '../core/cloudtypes';
import { CLOUD_KEY } from './cloudkey';

export const CLOUD_CONSENT_KEY = 'ampli-sync-consent';
export const CLOUD_CONSENT_VERSION = '2026-12-22';

export type CloudPhase = 'off' | 'wait' | 'busy' | 'ok' | 'offline' | 'signed-out' | 'other-tab' | 'conflict' | 'error';

export interface CloudView {
  phase: CloudPhase;
  at: number;
  big: string[];
  held: number;
}

export function readCloud(): CloudState | null {
  try {
    return normCloud(JSON.parse(localStorage.getItem(CLOUD_KEY) ?? 'null'));
  } catch (e) {
    void e;
    return null;
  }
}

export function saveCloud(s: CloudState | null): void {
  try {
    if (s) localStorage.setItem(CLOUD_KEY, JSON.stringify(s));
    else localStorage.removeItem(CLOUD_KEY);
  } catch (e) {
    void e;
  }
}

export function saveCloudConsent(at: number = Date.now()): void {
  try {
    localStorage.setItem(CLOUD_CONSENT_KEY, CLOUD_CONSENT_VERSION + ' ' + new Date(at).toISOString());
  } catch (e) {
    void e;
  }
}

const subs = new Set<() => void>();
const START: CloudView = { phase: 'off', at: 0, big: [], held: 0 };
let view = START;

export const cloudView = (): CloudView => view;

export function setCloudView(v: Partial<CloudView>): void {
  view = { ...view, ...v };
  subs.forEach(f => f());
}

export const resetCloudView = (): void => setCloudView(START);

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export const useCloudView = (): CloudView => useSyncExternalStore(subscribe, cloudView, cloudView);
