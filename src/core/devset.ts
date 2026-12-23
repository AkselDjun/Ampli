import type { DevSet, Line, Poles, RcdType, UzoSet } from './types';
import { RCD_STD, STD } from './norms';

export const CURVES = ['B', 'C', 'D'] as const;
export const RCD_TYPES: readonly RcdType[] = ['AC', 'A', 'F', 'B'];
export const ICU = [4.5, 6, 10] as const;
export const BRAND_MAX = 40;

export const autoIcu = (zs: number): number => ICU.find(x => x * 1000 >= 230 / zs) ?? ICU[ICU.length - 1];
export const UZO_SET_MAX = 40;
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const POLES: readonly Poles[] = ['1P', '1P+N', '2P', '3P', '3P+N', '4P'];

type Loose = Record<string, unknown>;
const obj = (v: unknown): Loose | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Loose) : null);
const brandOf = (v: unknown): string => (typeof v === 'string' ? v.trim().slice(0, BRAND_MAX) : '');

export function normDev(v: unknown): DevSet | undefined {
  const o = obj(v);
  if (!o) return undefined;
  const out: DevSet = {};
  if ((CURVES as readonly unknown[]).includes(o.curve)) out.curve = o.curve as DevSet['curve'];
  if (STD.includes(o.In as number)) out.In = o.In as number;
  if (POLES.includes(o.poles as Poles)) out.poles = o.poles as Poles;
  if ((ICU as readonly unknown[]).includes(o.icu)) out.icu = o.icu as number;
  if (RCD_TYPES.includes(o.rt as RcdType)) out.rt = o.rt as RcdType;
  const brand = brandOf(o.brand);
  if (brand) out.brand = brand;
  return Object.keys(out).length ? out : undefined;
}

export function normUzoOne(v: unknown): UzoSet | undefined {
  const o = obj(v);
  if (!o) return undefined;
  const out: UzoSet = {};
  if (RCD_TYPES.includes(o.rt as RcdType)) out.rt = o.rt as RcdType;
  if (o.sel === true) out.sel = true;
  if (RCD_STD.includes(o.In as number)) out.In = o.In as number;
  const brand = brandOf(o.brand);
  if (brand) out.brand = brand;
  return Object.keys(out).length ? out : undefined;
}

export function normUzoSet(v: unknown): Record<string, UzoSet> | undefined {
  const o = obj(v);
  if (!o) return undefined;
  const out: Record<string, UzoSet> = {};
  let n = 0;
  for (const [k, x] of Object.entries(o)) {
    if (n >= UZO_SET_MAX) break;
    const key = k.trim().slice(0, 60);
    const s = normUzoOne(x);
    if (!key || !s || BAD_KEYS.has(key)) continue;
    out[key] = s;
    n++;
  }
  return n ? out : undefined;
}

export const polesFor = (three: boolean, rcbo: boolean): Poles[] =>
  three ? (rcbo ? ['3P+N', '4P'] : ['3P', '3P+N', '4P']) : (rcbo ? ['1P+N', '2P'] : ['1P', '1P+N', '2P']);

export const poleMod = (p: Poles): number => (p === '1P' ? 1 : p === '3P' ? 3 : p === '1P+N' || p === '2P' ? 2 : 4);

export const rcdTag = (t: RcdType, sel = false): string => (t === 'AC' && !sel ? '' : 'тип ' + t + (sel ? ', S' : ''));

const devText = (d: DevSet): string => [
  d.curve ? 'кривая ' + d.curve : '',
  d.In ? d.In + ' А' : '',
  d.poles ?? '',
  d.icu ? String(d.icu).replace('.', ',') + ' кА' : '',
  d.rt ? 'тип ' + d.rt : '',
  d.brand ?? ''
].filter(Boolean).join(', ');

const uzoText = (u: UzoSet): string => [
  u.rt || u.sel ? 'тип ' + (u.rt ?? 'авто') + (u.sel ? ', S' : '') : '',
  u.In ? u.In + ' А' : '',
  u.brand ?? ''
].filter(Boolean).join(', ');

export function devSummary(lines: readonly Pick<Line, 'dev'>[], uzo: Record<string, UzoSet> | undefined, nos?: readonly string[]): string {
  const out = lines.map((l, i) => (l.dev && devText(l.dev) ? (nos?.[i] ?? 'Г' + (i + 1)) + ': ' + devText(l.dev) : '')).filter(Boolean);
  Object.entries(uzo ?? {}).forEach(([z, u]) => {
    const t = uzoText(u);
    if (t) out.push('УЗО «' + z + '»: ' + t);
  });
  return out.join('; ');
}
