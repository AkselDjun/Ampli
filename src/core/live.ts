import { LIVE_PREFIX, PASS_PREFIX } from './links';
import type { LiveAddress } from './links';

export { normLive, readLiveHash } from './links';

export const LIVE_DAYS = 90;
export const LIVE_MAX = 700_000;
export const REPLY_MAX = 40_000;
export const REPLIES_MAX = 10;

const IV = 12;
const KEY = 16;

const toB64 = (u: Uint8Array): string => {
  let s = '';
  u.forEach(c => { s += String.fromCharCode(c); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromB64 = (t: string): Uint8Array<ArrayBuffer> => {
  const s = atob(t.replace(/-/g, '+').replace(/_/g, '/'));
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
};

const random = (n: number): Uint8Array<ArrayBuffer> => crypto.getRandomValues(new Uint8Array(n));

export const newLive = (): LiveAddress => ({ id: toB64(random(KEY)), key: toB64(random(KEY)) });

export const addressUrl = (l: LiveAddress, prefix: string, base: string): string => base.split('#')[0] + prefix + l.id + '.' + l.key;

export const liveUrl = (l: LiveAddress, base: string): string => addressUrl(l, LIVE_PREFIX, base);
export const passUrl = (l: LiveAddress, base: string): string => addressUrl(l, PASS_PREFIX, base);

export const liveOpen = (l: { till: number } | undefined, now: number): boolean => !!l && l.till > now;

export type LiveKind = 'estimate' | 'reply' | 'pass' | 'ask';

const about = (l: LiveAddress, kind: LiveKind, iv: Uint8Array<ArrayBuffer>): AesGcmParams => ({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('ampli-live-v1:' + l.id + ':' + kind) });

const keyOf = (l: LiveAddress, use: 'encrypt' | 'decrypt'): Promise<CryptoKey> => crypto.subtle.importKey('raw', fromB64(l.key), 'AES-GCM', false, [use]);

export async function sealLive(l: LiveAddress, kind: LiveKind, text: string): Promise<string> {
  const iv = random(IV);
  const data = new Uint8Array(await crypto.subtle.encrypt(about(l, kind, iv), await keyOf(l, 'encrypt'), new TextEncoder().encode(text)));
  const out = new Uint8Array(IV + data.length);
  out.set(iv);
  out.set(data, IV);
  return toB64(out);
}

export async function openLive(l: LiveAddress, kind: LiveKind, data: string): Promise<string | null> {
  try {
    const u = fromB64(data);
    const plain = await crypto.subtle.decrypt(about(l, kind, u.slice(0, IV)), await keyOf(l, 'decrypt'), u.slice(IV));
    return new TextDecoder('utf-8', { fatal: true }).decode(plain);
  } catch (e) {
    void e;
    return null;
  }
}

export async function sealReplies(l: LiveAddress, texts: string[]): Promise<string> {
  return sealLive(l, 'reply', JSON.stringify(texts));
}

export async function openReplies(l: LiveAddress, data: string): Promise<string[]> {
  if (!data) return [];
  try {
    const list: unknown = JSON.parse((await openLive(l, 'reply', data)) ?? '[]');
    return Array.isArray(list) ? list.filter((t): t is string => typeof t === 'string').slice(0, REPLIES_MAX) : [];
  } catch (e) {
    void e;
    return [];
  }
}

export function liveMark(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36);
}
