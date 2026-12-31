import { ASK_PREFIX } from '../core/asks';
import { LIVE_PREFIX, PASS_PREFIX, TEAM_PREFIX, readApprovalHash, readEstimateHash, readOwnerHash, readShareHash } from '../core/links';
import { readSheetHash, sheetHash } from './deepLink';
import type { AppSheet, SheetId } from './types';

export type LinkKind = 'project' | 'owner' | 'estimate' | 'approval' | 'live' | 'pass' | 'ask' | 'team';

export interface AppLink {
  kind: LinkKind;
  data: string;
}

export interface AppLocation {
  link?: AppLink;
  sheet?: AppSheet;
  tab?: string;
  account?: 'in' | 'up';
}

const whole = (prefix: string) => (hash: string): string | null => (hash.startsWith(prefix) ? hash : null);

const READERS: [LinkKind, (hash: string) => string | null][] = [
  ['project', readShareHash],
  ['owner', readOwnerHash],
  ['estimate', readEstimateHash],
  ['approval', readApprovalHash],
  ['live', whole(LIVE_PREFIX)],
  ['pass', whole(PASS_PREFIX)],
  ['ask', whole(ASK_PREFIX)],
  ['team', whole(TEAM_PREFIX)]
];

export function parseLocation(hash: string): AppLocation {
  for (const [kind, read] of READERS) {
    const data = read(hash);
    if (data) return { link: { kind, data } };
  }
  if (hash === '#account' || hash === '#account/new') return { account: hash === '#account' ? 'in' : 'up' };
  const s = readSheetHash(hash);
  if (!s) return {};
  return s.tab ? { sheet: s.sheet, tab: s.tab } : { sheet: s.sheet };
}

export const currentHash = (): string => (typeof window === 'undefined' ? '' : window.location.hash);

let known = currentHash();

export const readLocation = (): AppLocation => {
  known = currentHash();
  return parseLocation(known);
};

const replaceHash = (hash: string): void => {
  try {
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search + hash);
    known = hash;
  } catch (e) {
    void e;
  }
};

export function markEntry(state: object): boolean {
  try {
    window.history.replaceState(state, '');
    return true;
  } catch (e) {
    void e;
    return false;
  }
}

export function clearLocation(): void {
  if (currentHash()) replaceHash('');
}

const listeners = new Set<(loc: AppLocation) => void>();

const unread = (cur: string): boolean => cur !== known && listeners.size > 0 && Object.keys(parseLocation(cur)).length > 0;

export function writeSheetLocation(sheet: SheetId, tab?: string): void {
  const cur = currentHash();
  const next = sheetHash(sheet, tab);
  if (next === cur || unread(cur)) return;
  if (!next && !readSheetHash(cur)) return;
  replaceHash(next);
}

const onHash = (): void => {
  const loc = readLocation();
  listeners.forEach(fn => fn(loc));
};

export function subscribeLocation(fn: (loc: AppLocation) => void): () => void {
  if (!listeners.size) window.addEventListener('hashchange', onHash);
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (!listeners.size) window.removeEventListener('hashchange', onHash);
  };
}
