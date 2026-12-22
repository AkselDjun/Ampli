import type { PushItem } from '../core/cloudtypes';
import type { CloudCode, Pulled } from './rest';

export type CloudAsk = { do: 'pull'; uid: string; since: string } | { do: 'push'; uid: string; item: PushItem };
export type CloudReply = { ok: true; value: Pulled | 'ok' | 'stale' } | { ok: false; code: CloudCode };
export type AskMessage = CloudAsk & { n: number };
export type ReplyMessage = CloudReply & { n: number };
