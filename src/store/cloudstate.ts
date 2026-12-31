import { useSyncExternalStore } from 'react';
import type { Port } from '../cloud/port';
import type { CloudState } from '../core/cloudtypes';
import { normCloud } from '../core/cloudtypes';
import { readLibCloud } from './libcloud';
import { putLocal } from './local';

export const CLOUD_KEY = 'ampli-sync';
export const SYNC_LOCK = 'ampli-sync';
export const OWN_KEY = 'ampli-sync-own';
export const AUTO_OF = 'ampli-autobackup-of';

export type CloudPhase = 'off' | 'wait' | 'busy' | 'ok' | 'offline' | 'signed-out' | 'unverified' | 'other-tab' | 'conflict' | 'full' | 'error';

export type LibView = 'off' | 'ask' | 'ok' | 'big' | 'newer' | 'error';

export interface CloudView {
  phase: CloudPhase;
  at: number;
  big: string[];
  held: number;
  lib: LibView;
  img: boolean;
  team: 'ok' | 'error';
}

export function readCloud(): CloudState | null {
  try {
    return normCloud(JSON.parse(localStorage.getItem(CLOUD_KEY) ?? 'null'));
  } catch (e) {
    void e;
    return null;
  }
}

export function saveCloud(s: CloudState | null): boolean {
  if (s) return putLocal(CLOUD_KEY, JSON.stringify(s));
  try {
    localStorage.removeItem(CLOUD_KEY);
    return true;
  } catch (e) {
    void e;
    return false;
  }
}

export function readOwn(uid: string): string[] {
  try {
    const o = JSON.parse(localStorage.getItem(OWN_KEY) ?? 'null') as { uid?: unknown; ids?: unknown } | null;
    return o?.uid === uid && Array.isArray(o.ids) ? o.ids.filter((id): id is string => typeof id === 'string') : [];
  } catch (e) {
    void e;
    return [];
  }
}

export function saveOwn(uid: string, ids: string[]): void {
  putLocal(OWN_KEY, JSON.stringify({ uid, ids }));
}

export function forgetCloud(): void {
  saveCloud(null);
  try {
    localStorage.removeItem(OWN_KEY);
  } catch (e) {
    void e;
  }
}

export function freeCopies(uid: string): void {
  try {
    localStorage.setItem(AUTO_OF, uid);
  } catch (e) {
    void e;
  }
}

export interface CloudHand {
  flush: () => Promise<string>;
  ask: Port['ask'];
  leave: () => Promise<boolean>;
}

let hand: CloudHand | null = null;
export const cloudHand = (): CloudHand | null => hand;
export const setCloudHand = (h: CloudHand | null): void => { hand = h; };

const subs = new Set<() => void>();
const START: CloudView = { phase: 'off', at: 0, big: [], held: 0, lib: 'off', img: false, team: 'ok' };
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

export const useCloudUid = (): string => useSyncExternalStore(subscribe, () => readCloud()?.uid ?? '', () => '');

export const useLibOwner = (): string => useSyncExternalStore(subscribe, () => readLibCloud()?.uid ?? '', () => '');

export const useCloudView = (): CloudView => useSyncExternalStore(subscribe, cloudView, cloudView);
