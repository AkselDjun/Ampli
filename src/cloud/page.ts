import { CloudError } from './rest';
import { look, markSeen, sendReply, tryCode } from './liverest';
import { lookPass } from './passrest';
import { tell } from './tell';
import type { AskMessage, CloudAsk, CloudReply } from './protocol';

const LIVE_ID = /^[A-Za-z0-9_-]{22}$/;
const USER_ID = /^[A-Za-z0-9]{1,128}$/;

const lost = (e: unknown): never => {
  void e;
  throw new CloudError('offline');
};
const signed = () => import('./signed').catch(lost);
const teams = () => import('./teamrest').catch(lost);

const badId = (m: CloudAsk): boolean => {
  if (m.do === 'invite') return !LIVE_ID.test(m.code) || !USER_ID.test(m.lead);
  const id = 'id' in m ? m.id : m.do === 'keepPass' || m.do === 'publish' || m.do === 'try' ? m.item.id : null;
  return id !== null && !LIVE_ID.test(id);
};

const answer = async (m: CloudAsk): Promise<CloudReply> => {
  try {
    if (badId(m)) return { ok: false, code: 'failed' };
    if (m.do === 'look') return { ok: true, value: await look(m.id) };
    if (m.do === 'pass') return { ok: true, value: await lookPass(m.id) };
    if (m.do === 'invite') return { ok: true, value: await (await teams()).lookInvite(m.lead, m.code) };
    if (m.do === 'seen') return { ok: true, value: await markSeen(m.id) };
    if (m.do === 'reply') return { ok: true, value: await sendReply(m.id, m.data, m.n, m.signed) };
    if (m.do === 'try') return { ok: true, value: await tryCode(m.item) };
    return await (await signed()).answerSigned(m);
  } catch (e) {
    return { ok: false, code: e instanceof CloudError ? e.code : 'failed' };
  }
};

export function serve(): void {
  window.addEventListener('message', (e: MessageEvent<AskMessage>) => {
    if (window.parent === window || e.source !== window.parent || e.origin !== window.location.origin || !e.data.ask) return;
    void answer(e.data.ask).then(r => tell(window.parent, { ...r, n: e.data.n }));
  });
}
