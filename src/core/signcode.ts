import type { LiveAddress } from './links';
import { isSignCode } from './links';
import { SEAL_ITER } from './crypto';

export const CODE_TRIES = 5;

const SPAN = 1_000_000;
const FAIR = Math.floor(2 ** 32 / SPAN) * SPAN;

const toB64 = (b: ArrayBuffer): string => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function newSignCode(was?: string): string {
  for (;;) {
    const [n] = crypto.getRandomValues(new Uint32Array(1));
    const code = String(n % SPAN).padStart(6, '0');
    if (n < FAIR && code !== was) return code;
  }
}

export const showCode = (code: string): string => code.slice(0, 3) + '\u00a0' + code.slice(3);

export function readCode(text: string): string | null {
  const code = text.replace(/[\s-]/g, '');
  return isSignCode(code) ? code : null;
}

async function hmac(key: Uint8Array<ArrayBuffer>, text: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toB64(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(text)));
}

export const codeProof = (l: LiveAddress, code: string): Promise<string> => hmac(new TextEncoder().encode(l.key), 'ampli-sign-v1:' + l.id + ':' + code);

export async function signReply(ref: string, code: string, reply: string): Promise<string> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  const key = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('ampli-sign-v1:' + ref), iterations: SEAL_ITER }, base, 256);
  return reply + '.' + await hmac(new Uint8Array(key), reply);
}

export type Proof = 'ok' | 'bad' | 'none';

export async function checkReply(ref: string, code: string, text: string): Promise<Proof> {
  const [reply, mac] = text.trim().split('.');
  if (!mac) return 'none';
  return await signReply(ref, code, reply) === reply + '.' + mac ? 'ok' : 'bad';
}
