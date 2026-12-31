import { putLocal } from './local';
import type { Images } from './libmerge';

export const LIB_CLOUD_KEY = 'ampli-sync-lib';

export interface LibCloud {
  uid: string;
  at: number | null;
  base: string | null;
  img: boolean;
  want: boolean | null;
  imgAt: number | null;
  imgBase: Images | null;
}

export const freshLibCloud = (uid: string): LibCloud => ({ uid, at: null, base: null, img: false, want: null, imgAt: null, imgBase: null });

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

export function normLibCloud(o: unknown): LibCloud | null {
  if (!o || typeof o !== 'object') return null;
  const x = o as Partial<Record<keyof LibCloud, unknown>>;
  if (typeof x.uid !== 'string' || !x.uid) return null;
  const b = x.imgBase && typeof x.imgBase === 'object' ? (x.imgBase as Partial<Record<keyof Images, unknown>>) : null;
  return {
    uid: x.uid,
    at: num(x.at),
    base: typeof x.base === 'string' ? x.base : null,
    img: x.img === true,
    want: typeof x.want === 'boolean' ? x.want : null,
    imgAt: num(x.imgAt),
    imgBase: b && { sign: str(b.sign), stamp: str(b.stamp) }
  };
}

export function readLibCloud(): LibCloud | null {
  try {
    return normLibCloud(JSON.parse(localStorage.getItem(LIB_CLOUD_KEY) ?? 'null'));
  } catch (e) {
    void e;
    return null;
  }
}

export function saveLibCloud(s: LibCloud | null): void {
  if (s) {
    putLocal(LIB_CLOUD_KEY, JSON.stringify(s));
    return;
  }
  try {
    localStorage.removeItem(LIB_CLOUD_KEY);
  } catch (e) {
    void e;
  }
}
