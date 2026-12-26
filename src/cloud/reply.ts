import type { LivePage } from '../core/cloudtypes';
import type { LiveAddress } from '../core/links';
import { CODE_TRIES, codeProof } from '../core/signcode';
import { REPLIES_MAX, REPLY_MAX, newLive, openReplies, sealReplies } from '../core/live';
import type { Port } from './port';

export type ReplyFail = 'offline' | 'closed' | 'many' | 'big' | 'changed';

export async function replyTo(port: Port, live: LiveAddress, next: (old: string[]) => string[], at?: number): Promise<string[] | ReplyFail> {
  const look = await port.ask({ do: 'look', id: live.id });
  if (!look.ok) return 'offline';
  const page = look.value as LivePage | null;
  if (!page) return 'closed';
  if (at !== undefined && page.at !== at) return 'changed';
  if (page.n >= REPLIES_MAX) return 'many';
  const texts = next(await openReplies(live, page.reply));
  const data = await sealReplies(live, texts);
  if (data.length > REPLY_MAX) return 'big';
  const r = await port.ask({ do: 'reply', id: live.id, data, n: page.n + 1 });
  return r.ok && r.value === 'ok' ? texts : 'offline';
}

export type SignFail = ReplyFail | 'code' | 'locked' | { left: number };

const TURNS = 4;

export async function signTo(port: Port, live: LiveAddress, text: string, at: number, code: string | null): Promise<string[] | SignFail> {
  let again = true;
  for (let turn = 1; ; turn++) {
    const look = await port.ask({ do: 'look', id: live.id });
    if (!look.ok) return 'offline';
    const page = look.value as LivePage | null;
    if (!page) return 'closed';
    if (page.at !== at) return 'changed';
    const old = await openReplies(live, page.reply);
    if (old.includes(text)) return old;
    if (page.gate === null) return replyTo(port, live, old => [...old, text], at);
    if (code === null) return 'code';
    if (page.n >= REPLIES_MAX) return 'many';
    if (page.tries >= CODE_TRIES) return 'locked';
    const texts = [...old, text];
    const reply = await sealReplies(live, texts);
    if (reply.length > REPLY_MAX) return 'big';
    const n = page.tries + 1;
    const tried = await port.ask({ do: 'try', item: { id: live.id, n, turn: newLive().id, proof: await codeProof(live, code), reply, stamp: page.stamp } });
    if (!tried.ok) return 'offline';
    if (tried.value === 'stale' && again) {
      again = false;
      continue;
    }
    if (tried.value !== 'ok') return 'offline';
    const sent = await port.ask({ do: 'reply', id: live.id, data: reply, n: page.n + 1, signed: true });
    if (sent.ok) return sent.value === 'ok' ? texts : 'offline';
    if (sent.code !== 'denied') return 'offline';
    const after = turn < TURNS ? await port.ask({ do: 'look', id: live.id }) : null;
    const now = after?.ok ? after.value as LivePage | null : null;
    if (now && (now.tries !== n || now.n !== page.n)) continue;
    return n >= CODE_TRIES ? 'locked' : { left: CODE_TRIES - n };
  }
}
