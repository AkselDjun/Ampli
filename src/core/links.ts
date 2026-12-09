import type { Project } from './types';
import type { WorkPrices } from './labor';
import type { Approval } from './deal';
import { normApproval } from './deal';

export const SHARE_PREFIX = '#p=';
export const OWNER_PREFIX = '#o=';
export const ESTIMATE_PREFIX = '#e=';
export const APPROVE_PREFIX = '#a=';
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
  tiers?: Markup;
  ref?: string;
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

export const hasLink = (hash: string): boolean => readShareHash(hash) !== null || readOwnerHash(hash) !== null || readEstimateHash(hash) !== null || readApprovalHash(hash) !== null;

const toB64 = (u: Uint8Array): string => {
  let s = '';
  u.forEach(c => { s += String.fromCharCode(c); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export function packApproval(a: Approval): string {
  const o = { ref: a.ref, name: a.name, tier: a.tier, drop: a.drop, total: a.total, at: a.at };
  return toB64(new TextEncoder().encode(JSON.stringify(o)));
}

export function unpackApproval(text: string): Approval | null {
  const t = text.trim();
  if (!t || t.length > APPROVE_LIMIT || !/^[A-Za-z0-9_-]+$/.test(t)) return null;
  try {
    const s = atob(t.replace(/-/g, '+').replace(/_/g, '/'));
    const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return normApproval(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(u)));
  } catch (e) {
    void e;
    return null;
  }
}

export const approvalUrl = (a: Approval, base: string): string => base.split('#')[0] + APPROVE_PREFIX + packApproval(a);
