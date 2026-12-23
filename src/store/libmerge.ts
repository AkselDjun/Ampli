import type { Lib } from './lib';
import { normLib } from './lib';

type Rec = Record<string, unknown>;

export interface Images {
  sign: string;
  stamp: string;
}

const KEYED = ['templates', 'shops', 'tools'];
const text = (v: unknown): string => JSON.stringify(v) ?? '';
const same = (a: unknown, b: unknown): boolean => text(a) === text(b);
const isRec = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);
const idOf = (v: unknown): string => String((v as { id?: unknown } | null)?.id ?? '');

const byId = (v: unknown): Rec => Object.fromEntries((Array.isArray(v) ? v : []).map(x => ['#' + idOf(x), x]));

function pick(base: unknown, mine: unknown, theirs: unknown, first: boolean): unknown {
  if (same(mine, theirs) || same(theirs, base)) return mine;
  if (same(mine, base)) return theirs;
  return first ? theirs : mine;
}

function merge(base: Rec, mine: Rec, theirs: Rec, first: boolean): Rec {
  const out: Rec = {};
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const [b, m, t] = [base[k], mine[k], theirs[k]];
    let v: unknown;
    if (KEYED.includes(k)) v = Object.values(merge(byId(b), byId(m), byId(t), first));
    else if (isRec(m) && isRec(t) && idOf(m) === '' && k !== 'cfg') v = merge(isRec(b) ? b : {}, m, t, first);
    else v = pick(b, m, t, first);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

const sorted = (o: Rec): Rec => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));

const bare = (l: Lib): Rec => {
  const { sign, stamp, ...brand } = l.brand;
  void sign;
  void stamp;
  return { brand, prices: sorted(l.prices), labor: sorted(l.labor as Rec), tiers: l.tiers, defs: sorted(l.defs as Rec), shops: l.shops, templates: l.templates };
};

export const cloudData = (l: Lib): string => text(bare(l));

export function mergeLib(base: Lib | null, mine: Lib, theirs: Lib): Lib {
  const from = bare(base ?? normLib(null));
  const out = normLib(merge(from, bare(mine), bare(theirs), !base));
  return { ...out, brand: { ...out.brand, sign: mine.brand.sign, stamp: mine.brand.stamp }, usage: mine.usage };
}

const mark = (s: string): string => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0;
  return s ? s.length + ':' + h.toString(36) : '';
};

export const markImages = (v: Images): Images => ({ sign: mark(v.sign), stamp: mark(v.stamp) });

export function mergeImages(base: Images | null, mine: Images, theirs: Images): Images {
  const one = (k: keyof Images): string => {
    const was = base ? base[k] : '';
    if (mark(mine[k]) === was) return theirs[k];
    if (mark(theirs[k]) === was) return mine[k];
    return base ? mine[k] : theirs[k];
  };
  return { sign: one('sign'), stamp: one('stamp') };
}
