import { CloudError } from './rest';
import { look, markSeen, sendReply } from './liverest';
import type { AskMessage, CloudReply } from './protocol';

const LIVE_ID = /^[A-Za-z0-9_-]{22}$/;

const signed = () => import('./signed').catch((e: unknown) => {
  void e;
  throw new CloudError('offline');
});

const answer = async (m: AskMessage): Promise<CloudReply> => {
  try {
    if ((m.do === 'look' || m.do === 'seen' || m.do === 'reply' || m.do === 'close') && !LIVE_ID.test(m.id)) return { ok: false, code: 'failed' };
    if (m.do === 'look') return { ok: true, value: await look(m.id) };
    if (m.do === 'seen') return { ok: true, value: await markSeen(m.id) };
    if (m.do === 'reply') return { ok: true, value: await sendReply(m.id, m.data, m.n) };
    return await (await signed()).answerSigned(m);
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
