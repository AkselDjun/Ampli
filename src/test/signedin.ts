import { vi } from 'vitest';
import type { CloudAsk, CloudReply } from '../cloud/protocol';
import { freshCloud } from '../core/cloudtypes';
import { saveCloud, setCloudHand } from '../store/cloudstate';

const b64 = (o: unknown): string => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const tokenOf = (uid: string, verified: boolean): string => {
  const now = Math.floor(Date.now() / 1000);
  return b64({ alg: 'none', type: 'JWT' }) + '.' + b64({ sub: uid, user_id: uid, email: uid + '@mail.test', email_verified: verified, iat: now, exp: now + 3600, auth_time: now, aud: 'demo-ampli', iss: 'https://securetoken.google.com/demo-ampli', firebase: { sign_in_provider: 'password' } }) + '.';
};

export const session: { uid: string; verified: boolean; down: boolean } = { uid: '', verified: true, down: false };

export const authOf = () => ({
  authStateReady: () => Promise.resolve(),
  currentUser: session.uid ? {
    uid: session.uid,
    email: session.uid + '@mail.test',
    emailVerified: session.verified,
    displayName: session.uid,
    phoneNumber: null,
    reload: () => Promise.resolve(),
    getIdToken: () => Promise.resolve(tokenOf(session.uid, session.verified)),
    getIdTokenResult: () => Promise.resolve({ token: tokenOf(session.uid, session.verified), claims: { email_verified: session.verified } })
  } : null
});

let n = 0;
const waiting = new Map<number, (r: CloudReply) => void>();
const parent = { postMessage: (r: CloudReply & { n: number }) => { waiting.get(r.n)?.(r); waiting.delete(r.n); } };

export const send = (ask: CloudAsk): Promise<CloudReply> => new Promise(done => {
  const id = ++n;
  waiting.set(id, done);
  window.dispatchEvent(new MessageEvent('message', { data: { n: id, ask }, origin: window.location.origin, source: parent as unknown as Window }));
});
export const port = { ask: send, close: (): void => undefined };

export const login = (uid: string, verified = true): void => {
  session.uid = uid;
  session.verified = verified;
  saveCloud(uid ? freshCloud(uid) : null);
};

let served = false;
type Net = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<Response>;

export async function connect(net: Net): Promise<void> {
  vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'demo-ampli.firebaseapp.com');
  vi.stubGlobal('fetch', (url: string, init: Parameters<Net>[1]) => (session.down ? Promise.reject(new TypeError('network')) : net(url, init)));
  Object.defineProperty(window, 'parent', { value: parent, configurable: true });
  if (!served) (await import('../cloud/page')).serve();
  served = true;
  setCloudHand({ ask: send, flush: () => Promise.resolve(''), leave: () => Promise.resolve(true) });
  session.down = false;
  login('');
}
