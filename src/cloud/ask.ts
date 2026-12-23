import type { AskPage, PriceAsk } from '../core/priceask';
import { ASK_DAYS, askMark, packAsk } from '../core/priceask';
import type { Refused } from './live';
import { sendLink } from './live';

export type Asked = { ok: true; ask: PriceAsk } | Refused;

export async function publishAsk(was: PriceAsk | undefined, draft: AskPage, skip: string[], now = Date.now()): Promise<Asked> {
  const page = { ...draft, at: now };
  const r = await sendLink(was, 'ask', ASK_DAYS, packAsk(page), now);
  if (!r.ok) return r;
  return { ok: true, ask: { ...r.at, shop: page.shop, note: page.note, mark: askMark(page), ...(skip.length ? { skip } : {}), ...(was?.quote ? { quote: was.quote } : {}) } };
}
