import { signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import { auth } from '../account/session';
import { personOf } from '../account/person';
import { CloudError, mine, pull, push } from './rest';
import type { AskMessage, CloudReply } from './protocol';

const tokenOf = async (u: User): Promise<string> => {
  const { token, claims } = await u.getIdTokenResult();
  if (claims.email_verified === true) return token;
  await u.reload();
  if (!u.emailVerified) throw new CloudError('unverified');
  return u.getIdToken(true);
};

const answer = async (m: AskMessage): Promise<CloudReply> => {
  try {
    await auth().authStateReady();
    if (m.do === 'leave') {
      await signOut(auth());
      return { ok: true, value: 'ok' };
    }
    const u = auth().currentUser;
    if (m.do === 'who') return { ok: true, value: u && personOf(u) };
    if (!u || u.uid !== m.uid) return { ok: false, code: 'signed-out' };
    const token = await tokenOf(u).catch((e: unknown) => {
      if (e instanceof CloudError) throw e;
      throw new CloudError((e as { code?: string }).code === 'auth/network-request-failed' ? 'offline' : 'signed-out');
    });
    const who = { uid: u.uid, token };
    if (m.do === 'mine') return { ok: true, value: await mine(who) };
    return { ok: true, value: m.do === 'pull' ? await pull(who, m.since) : await push(who, m.item, m.do === 'keep' ? 'mydata' : 'projects') };
  } catch (e) {
    return { ok: false, code: e instanceof CloudError ? e.code : 'failed' };
  }
};

export function serve(): void {
  window.addEventListener('message', (e: MessageEvent<AskMessage>) => {
    if (window.parent === window || e.source !== window.parent || e.origin !== window.location.origin) return;
    void answer(e.data).then(r => window.parent.postMessage({ ...r, n: e.data.n }, window.location.origin));
  });
}
