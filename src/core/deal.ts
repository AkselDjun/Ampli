import type { Cfg, Project } from './types';

export type DealTier = 'base' | 'safe' | 'max';

export type Guard = 'vr' | 'spd' | 'afdd';

export const GUARD_TITLE: Record<Guard, string> = { vr: 'реле напряжения', spd: 'УЗИП', afdd: 'УЗДП на розетках' };

const GUARD_ON: Record<Guard, string> = { vr: 'on', spd: 'on', afdd: 'sock' };
const GUARDS = Object.keys(GUARD_ON) as Guard[];

export interface Deal {
  tier: DealTier;
  drop: string[];
  total: number;
  at: number;
  added?: Guard[];
}

export interface Approval extends Deal {
  ref: string;
  name: string;
}

export const TIER_TITLE: Record<DealTier, string> = { base: 'Базовый', safe: 'Надёжный', max: 'Максимум' };

export const OPT_MAX = 60;
const NAME_MAX = 120;
const TOTAL_MAX = 10_000_000;

export const WORK_OPT = 'w:';
export const workOpt = (key: string): string => WORK_OPT + key;

const TIERS: readonly DealTier[] = ['base', 'safe', 'max'];
export const isTier = (v: unknown): v is DealTier => typeof v === 'string' && (TIERS as readonly string[]).includes(v);

export function normNames(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) {
    if (typeof x !== 'string') continue;
    const t = x.trim().slice(0, NAME_MAX);
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= OPT_MAX) break;
  }
  return out;
}

const money = (v: unknown): number => {
  const n = typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.min(TOTAL_MAX, Math.round(n * 100) / 100) : 0;
};

const when = (v: unknown): number => {
  const n = typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) && n > 0 && n < 8.64e15 ? n : 0;
};

export function normDeal(v: unknown): Deal | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  const at = when(o.at);
  if (!isTier(o.tier) || !at) return undefined;
  const added = o.added;
  return { tier: o.tier, drop: normNames(o.drop), total: money(o.total), at, ...(Array.isArray(added) ? { added: GUARDS.filter(g => added.includes(g)) } : {}) };
}

export function normApproval(v: unknown): Approval | null {
  const d = normDeal(v);
  if (!d) return null;
  const o = v as Record<string, unknown>;
  const ref = typeof o.ref === 'string' ? o.ref.trim().slice(0, 64) : '';
  if (!ref) return null;
  return { ...d, ref, name: typeof o.name === 'string' ? o.name.slice(0, 80) : '' };
}

export const toggleName = (list: string[] | undefined, name: string, on: boolean): string[] => {
  const cur = list ?? [];
  return normNames(on ? [...cur, name] : cur.filter(x => x !== name));
};

export function dropSet(deal: Deal | undefined): Set<string> {
  return new Set(deal?.drop ?? []);
}

export function tierCfg(cfg: Cfg, id: DealTier): Cfg {
  if (id === 'base') return cfg;
  const safe: Cfg = { ...cfg, vr: 'on', spd: 'on' };
  if (id === 'safe') return safe;
  return { ...safe, afdd: cfg.afdd === 'all' ? 'all' : 'sock' };
}

export function guardsAdded(from: Cfg, to: Cfg, had: readonly Guard[] = []): Guard[] {
  return GUARDS.filter(g => had.includes(g) || (to[g] === GUARD_ON[g] && from[g] !== GUARD_ON[g]));
}

export function dealProtection(p: Pick<Project, 'cfg' | 'deal'>): { list: Guard[]; sure: boolean } {
  if (!p.deal) return { list: [], sure: true };
  const { tier, added } = p.deal;
  const from = added ?? (tier === 'base' ? [] : GUARDS.filter(g => g !== 'afdd' || tier === 'max'));
  return { list: from.filter(g => p.cfg[g] === GUARD_ON[g]), sure: added !== undefined };
}

export function dropGuards(cfg: Cfg, list: readonly Guard[]): Cfg {
  const out = { ...cfg };
  list.forEach(g => { out[g] = 'off'; });
  return out;
}

export interface OrderReply {
  ref: string;
  name: string;
  n: number;
  total: number;
  base: number | null;
  at: number;
}

export function normOrderReply(v: unknown): OrderReply | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const n = typeof o.n === 'number' && Number.isInteger(o.n) && o.n > 0 && o.n <= 1000 ? o.n : 0;
  const at = when(o.at);
  const ref = typeof o.ref === 'string' ? o.ref.trim().slice(0, 64) : '';
  if (!n || !at || !ref) return null;
  return { ref, name: typeof o.name === 'string' ? o.name.slice(0, 80) : '', n, total: money(o.total), base: typeof o.base === 'number' ? money(o.base) : null, at };
}
