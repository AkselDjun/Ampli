import type { Project } from './types';
import type { WorkPrices } from './labor';
import type { Approval, OrderReply } from './deal';
import { normApproval, normOrderReply } from './deal';
import type { Cabinet } from './cabinet';

export const SHARE_PREFIX = '#p=';
export const OWNER_PREFIX = '#o=';
export const ESTIMATE_PREFIX = '#e=';
export const APPROVE_PREFIX = '#a=';
export const LIVE_PREFIX = '#v=';
export const PASS_PREFIX = '#b=';
export const TEAM_PREFIX = '#t=';
export const APPROVE_LIMIT = 6000;
export const LOCKED_VERSION = 's1.';

export const isLockedLink = (data: string): boolean => data.trim().startsWith(LOCKED_VERSION);

export const TIER_MARKUP_MAX = 300;

export type Markup = [number, number, number];

export function normMarkup(o: unknown): Markup | null {
  if (!Array.isArray(o) || o.length !== 3) return null;
  const out = o.map(v => (typeof v === 'number' && isFinite(v) ? Math.min(TIER_MARKUP_MAX, Math.max(0, Math.round(v))) : NaN));
  return out.some(v => isNaN(v)) ? null : (out as Markup);
}

export interface EstimateShare {
  p: Project;
  prices: Record<string, number>;
  labor: WorkPrices;
  company: string;
  contacts: string;
  at: number;
  tiers?: [Record<string, number>, Record<string, number>];
  ref?: string;
  cab?: Cabinet;
  code?: boolean;
}

const readHash = (hash: string, prefix: string): string | null => {
  if (!hash.startsWith(prefix)) return null;
  const v = hash.slice(prefix.length);
  return v.length > 0 ? v : null;
};

export const readShareHash = (hash: string): string | null => readHash(hash, SHARE_PREFIX);
export const readOwnerHash = (hash: string): string | null => readHash(hash, OWNER_PREFIX);
export const readEstimateHash = (hash: string): string | null => readHash(hash, ESTIMATE_PREFIX);

export const readApprovalHash = (hash: string): string | null => readHash(hash, APPROVE_PREFIX);

const LIVE_PART = /^[A-Za-z0-9_-]{22}$/;

export interface LiveAddress {
  id: string;
  key: string;
}

export interface Live extends LiveAddress {
  at: number;
  till: number;
  mark: string;
  got?: number;
}

export interface PassLink extends LiveAddress {
  at: number;
  mark: string;
}

export const readAddress = (hash: string, prefix: string): LiveAddress | null => {
  const [id, key, ...rest] = (readHash(hash, prefix) ?? '').split('.');
  return !rest.length && LIVE_PART.test(id) && LIVE_PART.test(key ?? '') ? { id, key } : null;
};

export const readLiveHash = (hash: string): LiveAddress | null => readAddress(hash, LIVE_PREFIX);
export const readPassHash = (hash: string): LiveAddress | null => readAddress(hash, PASS_PREFIX);

export interface TeamAddress {
  lead: string;
  code: string;
}

export function readTeamHash(hash: string): TeamAddress | null {
  const m = /^([A-Za-z0-9_-]{1,128})\.([A-Za-z0-9_-]{22})$/.exec(readHash(hash, TEAM_PREFIX) ?? '');
  return m && { lead: m[1], code: m[2] };
}

export const teamUrl = (a: TeamAddress, base: string): string => base.split('#')[0] + TEAM_PREFIX + a.lead + '.' + a.code;

export const isLiveAddress = (id: unknown, key: unknown): boolean => typeof id === 'string' && typeof key === 'string' && LIVE_PART.test(id) && LIVE_PART.test(key);

export const isSignCode = (v: unknown): v is string => typeof v === 'string' && /^\d{6}$/.test(v);

const isTime = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0;

export function normPass(v: unknown): PassLink | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const { id, key, at, mark } = v as Partial<Record<keyof PassLink, unknown>>;
  if (!isLiveAddress(id, key) || !isTime(at)) return undefined;
  return { id: id as string, key: key as string, at, mark: typeof mark === 'string' ? mark.slice(0, 40) : '' };
}

export function normLive(v: unknown): Live | undefined {
  const base = normPass(v);
  const { till, got } = (v ?? {}) as Partial<Record<keyof Live, unknown>>;
  return base && isTime(till) ? { id: base.id, key: base.key, at: base.at, till, mark: base.mark, ...(isTime(got) ? { got } : {}) } : undefined;
}

export const hasLink = (hash: string): boolean => readShareHash(hash) !== null || readOwnerHash(hash) !== null || readEstimateHash(hash) !== null || readApprovalHash(hash) !== null || readLiveHash(hash) !== null || readPassHash(hash) !== null;

const toB64 = (u: Uint8Array): string => {
  let s = '';
  u.forEach(c => { s += String.fromCharCode(c); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export function packApproval(a: Approval): string {
  const o = { ref: a.ref, name: a.name, tier: a.tier, drop: a.drop, total: a.total, at: a.at };
  return toB64(new TextEncoder().encode(JSON.stringify(o)));
}

function readReply(text: string): Record<string, unknown> | null {
  const m = text.length > APPROVE_LIMIT ? null : /^([A-Za-z0-9_-]+)(?:\.[A-Za-z0-9_-]{43})?$/.exec(text.trim());
  if (!m) return null;
  const t = m[1];
  try {
    const s = atob(t.replace(/-/g, '+').replace(/_/g, '/'));
    const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    const o: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(u));
    return o && typeof o === 'object' && !Array.isArray(o) ? (o as Record<string, unknown>) : null;
  } catch (e) {
    void e;
    return null;
  }
}

export function unpackApproval(text: string): Approval | null {
  const o = readReply(text);
  return o && o.o === undefined ? normApproval(o) : null;
}

export const replyUrl = (reply: string, base: string): string => base.split('#')[0] + APPROVE_PREFIX + reply;

export const approvalUrl = (a: Approval, base: string): string => replyUrl(packApproval(a), base);

export function packOrderReply(r: OrderReply): string {
  const o = { ref: r.ref, name: r.name, o: r.n, total: r.total, base: r.base, at: r.at };
  return toB64(new TextEncoder().encode(JSON.stringify(o)));
}

export function unpackOrderReply(text: string): OrderReply | null {
  const o = readReply(text);
  return o && o.o !== undefined ? normOrderReply({ ...o, n: o.o }) : null;
}

export const orderReplyUrl = (r: OrderReply, base: string): string => replyUrl(packOrderReply(r), base);
