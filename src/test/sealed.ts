import { LOCKED_VERSION, SHARE_VERSION, packProject } from '../core/share';
import type { Project } from '../core/types';

const AAD = new TextEncoder().encode('ampli-sealed-v1');

const toB64 = (bytes: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
};

const toUrl = (bytes: Uint8Array): string => toB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const fromUrl = (t: string): Uint8Array<ArrayBuffer> => {
  const s = atob(t.replace(/-/g, '+').replace(/_/g, '/'));
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
};

export async function sealParts(plain: Uint8Array<ArrayBuffer>, password: string, iter: number): Promise<{ salt: Uint8Array<ArrayBuffer>; iv: Uint8Array<ArrayBuffer>; data: Uint8Array<ArrayBuffer> }> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: AAD }, key, plain));
  return { salt, iv, data };
}

export async function sealBytes(plain: Uint8Array<ArrayBuffer>, password: string, iter = 600000): Promise<Uint8Array<ArrayBuffer>> {
  const { salt, iv, data } = await sealParts(plain, password, iter);
  const out = new Uint8Array(salt.length + iv.length + data.length);
  out.set(salt, 0);
  out.set(iv, salt.length);
  out.set(data, salt.length + iv.length);
  return out;
}

export async function sealFile(text: string, password: string, of: 'backup' | 'project' | 'mydata', iter = 100000): Promise<string> {
  const { salt, iv, data } = await sealParts(new TextEncoder().encode(text), password, iter);
  return JSON.stringify({ app: 'ampli', kind: 'sealed', v: 1, of, kdf: { name: 'PBKDF2', hash: 'SHA-256', iter, salt: toB64(salt) }, alg: 'AES-GCM', iv: toB64(iv), data: toB64(data) });
}

export async function sealLink(plain: Uint8Array<ArrayBuffer>, password: string): Promise<string> {
  return LOCKED_VERSION + toUrl(await sealBytes(plain, password));
}

export async function lockProject(p: Project, password: string): Promise<string> {
  return sealLink(fromUrl(packProject(p).slice(SHARE_VERSION.length)), password);
}
