import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import type { Project } from './types';
import { normWork } from './labor';
import { normProject } from './project';
import { NewerSchema, SCHEMA, isNewer } from './migrate';
import { ESTIMATE_PREFIX, OWNER_PREFIX, SHARE_PREFIX, LOCKED_VERSION, normMarkup } from './links';
import { openBytes, sealBytes } from './crypto';
import type { EstimateShare } from './links';
import { normCabinet } from './cabinet';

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

const slimProject = (p: Project) => ({
  schema: SCHEMA,
  name: p.name,
  updated: p.updated,
  address: p.address,
  client: p.client,
  author: p.author,
  cfg: p.cfg,
  lines: p.lines.map(l => ({ ...l, id: undefined, notes: undefined, apps: l.apps.map(a => ({ ...a, id: undefined })) })),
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

const packJson = (o: unknown): string => SHARE_VERSION + b64(deflateSync(strToU8(JSON.stringify(o)), { level: 9 }));

const inflateJson = (u: Uint8Array): unknown => {
  const raw = inflateSync(u, { out: new Uint8Array(INFLATE_LIMIT) });
  const end = raw.indexOf(0);
  return JSON.parse(strFromU8(end < 0 ? raw : raw.subarray(0, end)));
};

const unpackJson = (text: string): unknown => {
  const t = text.trim();
  if (!t.startsWith(SHARE_VERSION) || t.length > LINK_LIMIT) return null;
  return inflateJson(unb64(t.slice(SHARE_VERSION.length)));
};

export function packProject(p: Project): string {
  return packJson(slimProject(p));
}

const newerGuard = (o: unknown): unknown => {
  if (isNewer(o)) throw new NewerSchema();
  return o;
};

const passNewer = (e: unknown): null => {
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

export async function lockProject(p: Project, password: string): Promise<string> {
  const plain = deflateSync(strToU8(JSON.stringify(slimProject(p))), { level: 9 });
  return LOCKED_VERSION + b64(await sealBytes(new Uint8Array(plain), password));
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

export async function lockedUrl(p: Project, base: string, password: string, owner = false): Promise<string> {
  return base.split('#')[0] + (owner ? OWNER_PREFIX : SHARE_PREFIX) + await lockProject(p, password);
}

const priceMap = (o: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (!o || typeof o !== 'object') return out;
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    if (typeof v === 'number' && isFinite(v) && v >= 0) out[k.slice(0, 120)] = v;
  }
  return out;
};

export function packEstimate(e: EstimateShare): string {
  return packJson({ p: slimProject(e.p), prices: e.prices, labor: e.labor, company: e.company, contacts: e.contacts, at: e.at, ...(e.tiers ? { tiers: e.tiers } : {}), ...(e.ref ? { ref: e.ref } : {}), ...(e.cab ? { cab: e.cab } : {}) });
}

export function unpackEstimate(text: string): EstimateShare | null {
  try {
    const o = unpackJson(text) as Partial<Record<keyof EstimateShare, unknown>> | null;
    const p = o ? normProject(newerGuard(o.p)) : null;
    if (!o || !p) return null;
    const tiers = normMarkup(o.tiers);
    const cab = normCabinet(o.cab);
    return {
      p,
      prices: priceMap(o.prices),
      labor: normWork(o.labor),
      company: String(o.company ?? '').slice(0, 80),
      contacts: String(o.contacts ?? '').slice(0, 160),
      at: Number(o.at) || 0,
      ...(tiers ? { tiers } : {}),
      ...(typeof o.ref === 'string' && o.ref.trim() ? { ref: o.ref.trim().slice(0, 64) } : {}),
      ...(cab ? { cab } : {})
    };
  } catch (e) {
    return passNewer(e);
  }
}

export function estimateUrl(e: EstimateShare, base: string): string {
  return base.split('#')[0] + ESTIMATE_PREFIX + packEstimate(e);
}
