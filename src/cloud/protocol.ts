import type { MineDoc, PushItem } from '../core/cloudtypes';
import type { Person } from '../account/person';
import type { CloudCode, Pulled } from './rest';

export type CloudAsk = { do: 'who' } | { do: 'leave' } | { do: 'pull'; uid: string; since: string } | { do: 'push'; uid: string; item: PushItem } | { do: 'mine'; uid: string } | { do: 'keep'; uid: string; item: PushItem };
export type CloudReply = { ok: true; value: Pulled | MineDoc[] | Person | null | 'ok' | 'stale' } | { ok: false; code: CloudCode };
export type AskMessage = CloudAsk & { n: number };
export type ReplyMessage = CloudReply & { n: number };
