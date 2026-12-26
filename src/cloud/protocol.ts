import type { LiveInfo, LivePage, LivePush, LiveTry, MineDoc, PassDoc, PassPush, PushItem } from '../core/cloudtypes';
import type { InvitePage, TeamOp, TeamReply } from '../core/teamtypes';
import type { Person } from '../account/person';
import type { CloudCode, Pulled } from './rest';

export type OpenAsk = { do: 'look'; id: string } | { do: 'seen'; id: string } | { do: 'reply'; id: string; data: string; n: number; signed?: boolean } | { do: 'try'; item: LiveTry } | { do: 'pass'; id: string } | { do: 'invite'; lead: string; code: string };
export type LiveAsk = { do: 'links'; uid: string } | { do: 'publish'; uid: string; item: LivePush } | { do: 'close'; uid: string; id: string } | { do: 'gate'; uid: string; id: string; proof: string };
export type PassAsk = { do: 'keepPass'; uid: string; item: PassPush } | { do: 'closePass'; uid: string; id: string };
export type CloudAsk = OpenAsk | LiveAsk | PassAsk | { do: 'team'; uid: string; m: TeamOp } | { do: 'who' } | { do: 'leave' } | { do: 'pull'; uid: string; since: string } | { do: 'push'; uid: string; item: PushItem } | { do: 'mine'; uid: string } | { do: 'keep'; uid: string; item: PushItem };
export type CloudReply = { ok: true; value: Pulled | MineDoc[] | LiveInfo[] | LivePage | PassDoc | TeamReply | InvitePage | Person | null | 'ok' | 'stale' | 'locked' } | { ok: false; code: CloudCode };
export interface AskMessage { n: number; ask: CloudAsk }
export type ReplyMessage = CloudReply & { n: number };
