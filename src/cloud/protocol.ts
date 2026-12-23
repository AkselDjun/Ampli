import type { LiveInfo, LivePage, LivePush, MineDoc, PassDoc, PassPush, PushItem } from '../core/cloudtypes';
import type { Person } from '../account/person';
import type { CloudCode, Pulled } from './rest';

export type OpenAsk = { do: 'look'; id: string } | { do: 'seen'; id: string } | { do: 'reply'; id: string; data: string; n: number } | { do: 'pass'; id: string };
export type LiveAsk = { do: 'links'; uid: string } | { do: 'publish'; uid: string; item: LivePush } | { do: 'close'; uid: string; id: string };
export type PassAsk = { do: 'keepPass'; uid: string; item: PassPush } | { do: 'closePass'; uid: string; id: string };
export type CloudAsk = OpenAsk | LiveAsk | PassAsk | { do: 'who' } | { do: 'leave' } | { do: 'pull'; uid: string; since: string } | { do: 'push'; uid: string; item: PushItem } | { do: 'mine'; uid: string } | { do: 'keep'; uid: string; item: PushItem };
export type CloudReply = { ok: true; value: Pulled | MineDoc[] | LiveInfo[] | LivePage | PassDoc | Person | null | 'ok' | 'stale' } | { ok: false; code: CloudCode };
export type AskMessage = CloudAsk & { n: number };
export type ReplyMessage = CloudReply & { n: number };
