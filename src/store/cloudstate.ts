import { useSyncExternalStore } from 'react';
import type { CloudState } from '../core/cloudtypes';
import { freshCloud, normCloud } from '../core/cloudtypes';
import { CLOUD_KEY, CLOUD_OFF_KEY } from './cloudkey';

export type CloudPhase = 'off' | 'wait' | 'busy' | 'ok' | 'offline' | 'signed-out' | 'unverified' | 'other-tab' | 'conflict' | 'error';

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

const readOff = (): string => {
  try {
    return localStorage.getItem(CLOUD_OFF_KEY) ?? '';
  } catch (e) {
    void e;
    return '';
  }
};

const saveOff = (uid: string): void => {
  try {
    if (uid) localStorage.setItem(CLOUD_OFF_KEY, uid);
    else localStorage.removeItem(CLOUD_OFF_KEY);
  } catch (e) {
    void e;
  }
};

const tell = (): void => {
  window.dispatchEvent(new StorageEvent('storage'));
};

export const cloudOwner = (): string => readCloud()?.uid ?? readOff();

export function startCloud(uid: string, asked = false): void {
  if (readCloud()?.uid === uid || (!asked && cloudOwner())) return;
  saveOff('');
  saveCloud(freshCloud(uid));
  tell();
}

export function stopCloud(uid: string): void {
  saveCloud(null);
  saveOff(uid);
  tell();
}

export function forgetCloud(): void {
  saveCloud(null);
  saveOff('');
  tell();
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
