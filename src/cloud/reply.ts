import type { LivePage } from '../core/cloudtypes';
import type { LiveAddress } from '../core/links';
import { REPLIES_MAX, REPLY_MAX, openReplies, sealReplies } from '../core/live';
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
