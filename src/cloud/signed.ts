import { signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import { auth } from '../account/session';
import { personOf } from '../account/person';
import { CloudError, mine, pull, push } from './rest';
import type { Who } from './rest';
import { closeLink, links, publish, setGate } from './liverest';
import { closePass, keepPass } from './passrest';
import type { CloudAsk, CloudReply, OpenAsk } from './protocol';

export type SignedAsk = Exclude<CloudAsk, OpenAsk>;

const tokenOf = async (u: User): Promise<string> => {
  const { token, claims } = await u.getIdTokenResult();
  if (claims.email_verified === true) return token;
  await u.reload();
  if (!u.emailVerified) throw new CloudError('unverified');
  return u.getIdToken(true);
};

const work = (who: Who, m: Exclude<SignedAsk, { do: 'who' | 'leave' }>) => {
  switch (m.do) {
    case 'pull': return pull(who, m.since);
    case 'push': return push(who, m.item);
    case 'keep': return push(who, m.item, 'mydata');
    case 'mine': return mine(who);
    case 'links': return links(who);
    case 'publish': return publish(who, m.item);
    case 'close': return closeLink(who, m.id);
    case 'gate': return setGate(who, m.id, m.proof);
    case 'keepPass': return keepPass(who, m.item);
    case 'closePass': return closePass(who, m.id);
    case 'team': return import('./teamrest').then(t => t.teamWork(who, m.m), (e: unknown) => {
      void e;
      throw new CloudError('offline');
    });
  }
};

const refused = (e: unknown): never => {
  if (e instanceof CloudError) throw e;
  throw new CloudError((e as { code?: string }).code === 'auth/network-request-failed' ? 'offline' : 'signed-out');
};

const RENEWED_MS = 20_000;
let renewed = 0;

const renew = async (u: User): Promise<string> => {
  const old = Date.now() - renewed > RENEWED_MS;
  const token = await u.getIdToken(old).catch(refused);
  if (old) renewed = Date.now();
  return token;
};

export async function answerSigned(m: SignedAsk): Promise<CloudReply> {
  await auth().authStateReady();
  if (m.do === 'leave') {
    await signOut(auth());
    return { ok: true, value: 'ok' };
  }
  const u = auth().currentUser;
  if (m.do === 'who') return { ok: true, value: u && personOf(u) };
  if (!u || u.uid !== m.uid) return { ok: false, code: 'signed-out' };
  const token = await tokenOf(u).catch(refused);
  return { ok: true, value: await work({ uid: u.uid, token, renew: () => renew(u) }, m) };
}
