import { normFloor } from '../core/floor';
import type { FloorRoom } from '../core/floor';
import { normWeak, weakStarted } from '../core/weak';
import type { Weak } from '../core/weak';
import { normProject, uniqName } from '../core/project';
import type { Cfg, Line } from '../core/types';
import { pn } from '../core/format';
import { nid } from '../core/ids';
import { normDefs } from '../core/projdefs';
import type { DefKey, ProjDefs } from '../core/projdefs';
import { USAGE_LIMIT, normName } from '../core/catalog';
import { lockEnabled, openText, sealText, vaultOpen, watchVault } from './vault';
import type { Usage } from '../core/catalog';
import { isWorkKey } from '../core/labor';
import type { WorkKey, WorkPrices } from '../core/labor';
import { TIER_MARKUP_MAX, normMarkup } from '../core/links';
import type { Markup } from '../core/links';
import { normShops } from '../core/market';
import type { Shop } from '../core/market';
import { RECHECK_YEARS_MAX, TOOLS_MAX, WARRANTY_MAX, emptyProfile, normProfile, profileValue, toolId } from '../core/profile';
import type { ExecKind, Profile, ProfileField, Tool } from '../core/profile';
import { isSignImage } from '../core/signs';

export const LIB_KEY = 'ampli-lib-v1';
export const TPL_MAX = 200;
export const PRICES_MAX = 5000;

export interface UserTpl {
  id: string;
  name: string;
  cfg: Cfg;
  lines: Line[];
  floor?: FloorRoom[];
  weak?: Weak;
}

export type Brand = Profile;

export interface Lib {
  templates: UserTpl[];
  prices: Record<string, number>;
  brand: Brand;
  usage: Record<string, Usage>;
  labor: WorkPrices;
  tiers: { on: boolean; markup: Markup };
  shops: Shop[];
  defs: ProjDefs;
}

export const emptyBrand = (): Brand => emptyProfile();
export const emptyLib = (): Lib => ({ templates: [], prices: {}, brand: emptyBrand(), usage: {}, labor: {}, tiers: { on: false, markup: [0, 0, 0] }, shops: [], defs: {} });

export function normLib(o: unknown): Lib {
  const lib = emptyLib();
  if (!o || typeof o !== 'object') return lib;
  const x = o as Partial<Record<keyof Lib, unknown>>;
  if (Array.isArray(x.templates)) {
    for (const t of x.templates as unknown[]) {
      if (lib.templates.length >= TPL_MAX) break;
      const u = t as Partial<UserTpl> | null;
      if (!u || typeof u.name !== 'string' || !Array.isArray(u.lines) || !u.cfg) continue;
      const p = normProject({ cfg: u.cfg, lines: u.lines });
      if (!p) continue;
      lib.templates.push({ id: String(u.id || nid()).slice(0, 40), name: u.name.slice(0, 60), cfg: p.cfg, lines: p.lines, ...(normFloor(u.floor).length ? { floor: normFloor(u.floor) } : {}), ...(weakStarted(normWeak(u.weak)) ? { weak: normWeak(u.weak) } : {}) });
    }
  }
  if (x.prices && typeof x.prices === 'object') {
    for (const [k, v] of Object.entries(x.prices as Record<string, unknown>).slice(0, PRICES_MAX)) {
      const n = pn(v, NaN);
      if (k.length <= 200 && isFinite(n) && n >= 0) lib.prices[k] = n;
    }
  }
  if (x.labor && typeof x.labor === 'object') {
    for (const [k, v] of Object.entries(x.labor as Record<string, unknown>)) {
      const n = pn(v, NaN);
      if (isWorkKey(k) && isFinite(n) && n >= 0) lib.labor[k] = n;
    }
  }
  if (x.usage && typeof x.usage === 'object') {
    for (const [k, v] of Object.entries(x.usage as Record<string, unknown>)) {
      const u = v as Partial<Usage> | null;
      const n = Number(u?.n);
      if (u && n > 0 && isFinite(n)) lib.usage[k] = { n: Math.floor(n), at: Number(u.at) || 0 };
    }
  }
  if (x.tiers && typeof x.tiers === 'object') {
    const t = x.tiers as { on?: unknown; markup?: unknown };
    lib.tiers = { on: t.on === true, markup: normMarkup(t.markup) ?? [0, 0, 0] };
  }
  lib.shops = normShops(x.shops);
  lib.defs = normDefs(x.defs);
  lib.brand = normProfile(x.brand);
  return lib;
}

const LIB_ID = 'lib';
const isVaultText = (r: string): boolean => r.trimStart().startsWith('{"vault"');

let opened: { raw: string; o: unknown } | null = null;
let blocked = false;
let chain: Promise<void> = Promise.resolve();
let held: Lib | null = null;
let watching = false;

const flushHeld = (): void => {
  if (!held || !vaultOpen()) return;
  const l = held;
  held = null;
  saveLib(l);
};

export async function prepareLockedLib(): Promise<void> {
  opened = null;
  const raw = localStorage.getItem(LIB_KEY);
  if (!raw || !isVaultText(raw)) return;
  try {
    opened = { raw, o: await openText(raw, LIB_ID) };
  } catch (e) {
    void e;
  }
}

export function loadLib(): Lib {
  blocked = false;
  try {
    const r = localStorage.getItem(LIB_KEY);
    if (!r) return emptyLib();
    if (isVaultText(r)) {
      if (opened?.raw === r) return normLib(opened.o);
      blocked = true;
      return emptyLib();
    }
    return normLib(JSON.parse(r));
  } catch (e) {
    void e;
    return emptyLib();
  }
}

export function saveLib(l: Lib): boolean {
  if (blocked) return false;
  try {
    if (lockEnabled()) {
      if (!vaultOpen()) {
        held = l;
        if (!watching) {
          watching = true;
          watchVault(flushHeld);
        }
        return true;
      }
      held = null;
      chain = chain.then(async () => {
        const text = await sealText(l, LIB_ID);
        if (vaultOpen() && lockEnabled()) localStorage.setItem(LIB_KEY, text);
      }).catch(() => undefined);
      return true;
    }
    held = null;
    localStorage.setItem(LIB_KEY, JSON.stringify(l));
    return true;
  } catch (e) {
    void e;
    return false;
  }
}

export const libIdle = (): Promise<void> => chain;

export function resetLibStore(): void {
  opened = null;
  blocked = false;
  held = null;
}

export async function rewriteLib(): Promise<void> {
  await chain;
  const raw = localStorage.getItem(LIB_KEY);
  if (!raw) return;
  const sealed = isVaultText(raw);
  if (sealed === lockEnabled()) return;
  if (sealed) localStorage.setItem(LIB_KEY, JSON.stringify(normLib(await openText(raw, LIB_ID))));
  else localStorage.setItem(LIB_KEY, await sealText(normLib(JSON.parse(raw)), LIB_ID));
}

export type LibAction =
  | { t: 'addTpl'; name: string; cfg: Cfg; lines: Line[]; floor?: FloorRoom[]; weak?: Weak }
  | { t: 'delTpl'; id: string }
  | { t: 'price'; name: string; value: string }
  | { t: 'clearPrices' }
  | { t: 'labor'; key: WorkKey; value: string }
  | { t: 'use'; name: string; at?: number }
  | { t: 'clearUsage' }
  | { t: 'brand'; field: ProfileField; value: string }
  | { t: 'execKind'; kind: ExecKind }
  | { t: 'brandImg'; field: 'sign' | 'stamp'; value: string }
  | { t: 'brandNum'; field: 'warranty' | 'recheck'; value: string }
  | { t: 'toolAdd'; name?: string }
  | { t: 'toolSet'; id: string; field: Exclude<keyof Tool, 'id'>; value: string }
  | { t: 'toolDel'; id: string }
  | { t: 'logo'; value: string }
  | { t: 'tiersOn'; on: boolean }
  | { t: 'tierMarkup'; i: 0 | 1 | 2; value: string }
  | { t: 'shopAdd'; site: string }
  | { t: 'shopDel'; id: string }
  | { t: 'renTpl'; id: string; name: string }
  | { t: 'defs'; key: DefKey; value: string }
  | { t: 'replaceLib'; lib: Lib };

export function libReducer(l: Lib, a: LibAction): Lib {
  switch (a.t) {
    case 'addTpl': {
      const name = uniqName(l.templates.map(t => t.name), a.name.trim() || 'Мой шаблон');
      const copy: UserTpl = { id: nid() + Date.now().toString(36), name: name.slice(0, 60), cfg: { ...a.cfg }, lines: JSON.parse(JSON.stringify(a.lines)), ...(a.floor?.length ? { floor: normFloor(a.floor) } : {}), ...(weakStarted(a.weak) ? { weak: normWeak(a.weak) } : {}) };
      return { ...l, templates: [...l.templates, copy] };
    }
    case 'replaceLib':
      return { ...normLib(a.lib), usage: l.usage };
    case 'renTpl': {
      const name = a.name.replace(/\s+/g, ' ').trim().slice(0, 60);
      return name ? { ...l, templates: l.templates.map(x => (x.id === a.id ? { ...x, name } : x)) } : l;
    }
    case 'defs': {
      const rest: Record<string, unknown> = { ...l.defs };
      delete rest[a.key];
      return { ...l, defs: normDefs(a.value === '' ? rest : { ...rest, [a.key]: a.value }) };
    }
    case 'delTpl':
      return { ...l, templates: l.templates.filter(x => x.id !== a.id) };
    case 'price': {
      const prices = { ...l.prices };
      const n = pn(a.value, NaN);
      if (isFinite(n) && n >= 0) prices[a.name] = Math.min(n, 1000000);
      else delete prices[a.name];
      return { ...l, prices };
    }
    case 'clearPrices':
      return { ...l, prices: {} };
    case 'labor': {
      const labor = { ...l.labor };
      const v = a.value.trim();
      const n = pn(v, NaN);
      if (v === '' || !isFinite(n) || n < 0) delete labor[a.key];
      else labor[a.key] = Math.min(n, 100000);
      return { ...l, labor };
    }
    case 'use': {
      const k = normName(a.name);
      if (!k) return l;
      const usage = { ...l.usage, [k]: { n: (l.usage[k]?.n ?? 0) + 1, at: a.at ?? Date.now() } };
      const keys = Object.keys(usage);
      if (keys.length > USAGE_LIMIT) {
        keys.sort((p, q) => usage[p].at - usage[q].at).slice(0, keys.length - USAGE_LIMIT).forEach(d => { delete usage[d]; });
      }
      return { ...l, usage };
    }
    case 'clearUsage':
      return { ...l, usage: {} };
    case 'brand':
      return { ...l, brand: { ...l.brand, [a.field]: profileValue(a.field, a.value) } };
    case 'execKind':
      return { ...l, brand: { ...l.brand, kind: a.kind } };
    case 'brandImg': {
      const ok = a.value === '' || (a.field === 'sign' ? isSignImage(a.value) : a.value.startsWith('data:image/'));
      return ok ? { ...l, brand: { ...l.brand, [a.field]: a.value } } : l;
    }
    case 'brandNum': {
      const n = Math.round(pn(a.value.trim(), 0));
      const max = a.field === 'warranty' ? WARRANTY_MAX : RECHECK_YEARS_MAX;
      return { ...l, brand: { ...l.brand, [a.field]: isFinite(n) ? Math.min(max, Math.max(0, n)) : 0 } };
    }
    case 'toolAdd':
      return l.brand.tools.length >= TOOLS_MAX ? l : { ...l, brand: { ...l.brand, tools: [...l.brand.tools, { id: toolId(), name: (a.name ?? '').slice(0, 60), serial: '', until: '' }] } };
    case 'toolSet': {
      const max = a.field === 'name' ? 60 : a.field === 'serial' ? 30 : 10;
      return { ...l, brand: { ...l.brand, tools: l.brand.tools.map(t => (t.id === a.id ? { ...t, [a.field]: a.value.slice(0, max) } : t)) } };
    }
    case 'toolDel':
      return { ...l, brand: { ...l.brand, tools: l.brand.tools.filter(t => t.id !== a.id) } };
    case 'logo':
      return { ...l, brand: { ...l.brand, logo: a.value } };
    case 'tiersOn':
      return { ...l, tiers: { ...l.tiers, on: a.on } };
    case 'tierMarkup': {
      const n = pn(a.value.trim(), 0);
      const markup: Markup = [...l.tiers.markup];
      markup[a.i] = isFinite(n) ? Math.min(TIER_MARKUP_MAX, Math.max(0, Math.round(n))) : 0;
      return { ...l, tiers: { ...l.tiers, markup } };
    }
    case 'shopAdd': {
      const shops = normShops([...l.shops, a.site]);
      return shops.length === l.shops.length ? l : { ...l, shops };
    }
    case 'shopDel':
      return { ...l, shops: l.shops.filter(x => x.id !== a.id) };
    default:
      return l;
  }
}
