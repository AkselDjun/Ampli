import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import type { Project } from './types';
import type { SitePlan } from './planpoints';
import { normPlan } from './planpoints';
import { flatLevels } from './roomplan';
import { normWork } from './labor';
import { normProject } from './project';
import { NewerSchema, SCHEMA, isNewer } from './migrate';
import { ESTIMATE_PREFIX, OWNER_PREFIX, SHARE_PREFIX, LOCKED_VERSION, normMarkup } from './links';
import { openBytes } from './crypto';
import type { EstimateShare } from './links';
import { normCabinet } from './cabinet';
import type { Deal } from './deal';
import { tierMarkup, tierPrices } from './tiers';
import { EXTRA_MAX, ORDER_MAX, billExtras, normExtras } from './changes';

export * from './links';

export const SHARE_VERSION = 'v1.';

const INFLATE_LIMIT = 2_000_000;
export const LINK_LIMIT = 1_000_000;

const b64 = (u: Uint8Array): string => {
  let s = '';
  u.forEach(c => { s += String.fromCharCode(c); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const unb64 = (t: string): Uint8Array => {
  const s = atob(t.replace(/-/g, '+').replace(/_/g, '/'));
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
};

export const slimProject = (p: Project) => ({
  schema: SCHEMA,
  name: p.name,
  updated: p.updated,
  address: p.address,
  client: p.client,
  author: p.author,
  cfg: p.cfg,
  lines: p.lines.map(l => ({ ...l, id: l.feed ? l.id : undefined, notes: undefined, apps: l.apps.map(a => ({ ...a, id: undefined })) })),
  rooms: p.rooms,
  checks: p.checks,
  proto: p.proto,
  work: p.work,
  acts: p.acts,
  old: p.old,
  ...(p.opt?.length ? { opt: p.opt } : {}),
  ...(p.market ? { market: p.market } : {}),
  floor: p.floor?.map(r => ({ ...r, id: undefined })),
  weak: p.weak ? { ...p.weak, pts: p.weak.pts.map(q => ({ ...q, id: undefined })) } : undefined
});

export function slimPlan(p: Pick<Project, 'plan' | 'lines' | 'show3d'>): SitePlan | undefined {
  const { plan } = p;
  if (!p.show3d || !plan || !flatLevels(plan).length) return undefined;
  const at = new Map(p.lines.map((l, i) => [l.id, String(i)]));
  const no = (id: string): string => at.get(id) ?? '';
  const known = <T extends { line: string }>(all: T[]): T[] => all.flatMap(q => (at.has(q.line) ? [{ ...q, line: no(q.line) }] : []));
  return {
    levels: plan.levels.map(({ img: _img, ceilOk: _ok, ...lv }) => {
      void _img;
      void _ok;
      return { ...lv, ...(lv.rooms ? { rooms: lv.rooms.map(({ sz: _sz, area: _area, ...r }) => { void _sz; void _area; return r; }) } : {}), panels: lv.panels.flatMap(q => (!q.board || at.has(q.board) ? [{ ...q, board: no(q.board) }] : [])), pts: known(lv.pts), boxes: known(lv.boxes) };
    }),
    ...(plan.way ? { way: plan.way } : {}),
    ...(plan.ways ? { ways: Object.fromEntries(Object.entries(plan.ways).flatMap(([id, w]) => (at.has(id) ? [[no(id), w]] : []))) } : {}),
    ...(plan.loops ? { loops: plan.loops.flatMap(id => at.get(id) ?? []) } : {})
  };
}

export const packJson = (o: unknown): string => SHARE_VERSION + b64(deflateSync(strToU8(JSON.stringify(o)), { level: 9 }));

const inflateJson = (u: Uint8Array): unknown => {
  const raw = inflateSync(u, { out: new Uint8Array(INFLATE_LIMIT) });
  const end = raw.indexOf(0);
  return JSON.parse(strFromU8(end < 0 ? raw : raw.subarray(0, end)));
};

export const unpackJson = (text: string): unknown => {
  const t = text.trim();
  if (!t.startsWith(SHARE_VERSION) || t.length > LINK_LIMIT) return null;
  return inflateJson(unb64(t.slice(SHARE_VERSION.length)));
};

export function packProject(p: Project): string {
  return packJson({ ...slimProject(p), ...(p.part ? { part: p.part } : {}) });
}

export const newerGuard = (o: unknown): unknown => {
  if (isNewer(o)) throw new NewerSchema();
  return o;
};

export const passNewer = (e: unknown): null => {
  if (e instanceof NewerSchema) throw e;
  return null;
};

export function unpackProject(text: string): Project | null {
  try {
    return normProject(newerGuard(unpackJson(text)));
  } catch (e) {
    return passNewer(e);
  }
}

export function shareUrl(p: Project, base: string): string {
  return base.split('#')[0] + SHARE_PREFIX + packProject(p);
}

export function ownerUrl(p: Project, base: string): string {
  return base.split('#')[0] + OWNER_PREFIX + packProject(p);
}

export async function unlockProject(text: string, password: string): Promise<Project | null> {
  const t = text.trim();
  if (!t.startsWith(LOCKED_VERSION) || t.length > LINK_LIMIT) return null;
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = new Uint8Array(unb64(t.slice(LOCKED_VERSION.length)));
  } catch (e) {
    void e;
    return null;
  }
  let plain: Uint8Array;
  try {
    plain = await openBytes(bytes, password);
  } catch (e) {
    if (e instanceof Error && e.message === 'wrong password') throw e;
    return null;
  }
  try {
    return normProject(newerGuard(inflateJson(plain)));
  } catch (e) {
    return passNewer(e);
  }
}

const priceMap = (o: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (!o || typeof o !== 'object') return out;
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    if (typeof v === 'number' && isFinite(v) && v >= 0) out[k.slice(0, 120)] = v;
  }
  return out;
};

const priceDiff = (from: Record<string, number>, to: Record<string, number>): Record<string, number> => Object.fromEntries(Object.entries(to).filter(([n, v]) => from[n] !== v));

function linkPrices(o: { prices?: unknown; up?: unknown; tiers?: unknown }, deal: Deal | undefined): Pick<EstimateShare, 'prices' | 'tiers'> {
  const prices = priceMap(o.prices);
  if (Array.isArray(o.up) && o.up.length === 2) {
    const safe = { ...prices, ...priceMap(o.up[0]) };
    return { prices, tiers: [safe, { ...safe, ...priceMap(o.up[1]) }] };
  }
  const markup = normMarkup(o.tiers);
  if (!markup) return { prices };
  const [base, safe, max] = tierPrices(prices, tierMarkup(markup, deal));
  return deal ? { prices: base } : { prices: base, tiers: [safe, max] };
}

export function packEstimate(e: EstimateShare): string {
  const extras = billExtras(e.p);
  const flat = slimPlan(e.p);
  return packJson({ p: slimProject(e.p), ...(flat ? { flat } : {}), ...(extras.length ? { extras } : {}), prices: e.prices, labor: e.labor, company: e.company, contacts: e.contacts, at: e.at, ...(e.tiers ? { up: [priceDiff(e.prices, e.tiers[0]), priceDiff(e.tiers[0], e.tiers[1])] } : {}), ...(e.ref ? { ref: e.ref } : {}), ...(e.cab ? { cab: e.cab } : {}), ...(e.code ? { code: true } : {}) });
}

export function unpackEstimate(text: string): EstimateShare | null {
  try {
    const o = unpackJson(text) as Partial<Record<keyof EstimateShare | 'extras' | 'up' | 'flat', unknown>> | null;
    const q = o ? normProject(newerGuard(o.p)) : null;
    if (!o || !q) return null;
    const cab = normCabinet(o.cab);
    const extras = o.extras === undefined ? cab?.orders.flatMap(x => x.extras) : normExtras(o.extras, EXTRA_MAX * (ORDER_MAX + 1));
    const plan = normPlan(o.flat, id => (typeof id === 'string' && /^\d{1,3}$/.test(id) ? q.lines[Number(id)]?.id : undefined));
    const p: Project = { ...q, plan, ...(extras?.length ? { extras } : {}) };
    return {
      p,
      ...linkPrices(o, cab?.deal),
      labor: normWork(o.labor),
      company: String(o.company ?? '').slice(0, 80),
      contacts: String(o.contacts ?? '').slice(0, 160),
      at: Number(o.at) || 0,
      ...(typeof o.ref === 'string' && o.ref.trim() ? { ref: o.ref.trim().slice(0, 64) } : {}),
      ...(cab ? { cab } : {}),
      ...(o.code === true ? { code: true } : {})
    };
  } catch (e) {
    return passNewer(e);
  }
}

export function estimateUrl(e: EstimateShare, base: string): string {
  return base.split('#')[0] + ESTIMATE_PREFIX + packEstimate(e);
}
