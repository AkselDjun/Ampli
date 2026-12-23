import type { TeamRole } from './team';

export interface TeamPerson {
  uid: string;
  name: string;
  role: TeamRole;
}

export interface TeamInvite {
  code: string;
  role: TeamRole;
  till: number;
}

export interface InvitePage {
  team: string;
  by: string;
  role: TeamRole;
  till: number;
}

export interface SharedObject {
  id: string;
  updated: number;
  marked: string;
}

export interface SharedCopy extends SharedObject {
  data: string;
  schema: number;
}

export interface LeadDoc {
  name: string;
  people: TeamPerson[];
  invites: TeamInvite[];
  objects: SharedObject[];
}

export interface CrewDoc {
  lead: string;
  name: string;
  role: TeamRole;
  me: string;
  objects: SharedObject[];
}

export interface MarksDoc {
  by: string;
  role: TeamRole;
  data: string;
  rev: string;
}

export type TeamOp =
  | { op: 'lead' }
  | { op: 'crews' }
  | { op: 'setup'; name: string }
  | { op: 'invite'; code: string; role: TeamRole; till: number; team: string; by: string }
  | { op: 'uninvite'; code: string }
  | { op: 'role'; member: string; role: TeamRole }
  | { op: 'remove'; member: string }
  | { op: 'share'; id: string; who: string[]; data: string; updated: number }
  | { op: 'close'; id: string }
  | { op: 'object'; lead: string; id: string }
  | { op: 'marks'; lead: string; id: string }
  | { op: 'mark'; lead: string; id: string; role: TeamRole; data: string; rev: string }
  | { op: 'join'; lead: string; code: string; name: string; role: TeamRole }
  | { op: 'leave'; lead: string };

export type TeamReply = LeadDoc | CrewDoc[] | SharedCopy | MarksDoc[] | null | 'ok' | 'stale';

export const INVITE_DAYS = 7;
export const COPY_MAX_BYTES = 900_000;
export const MARKS_MAX_BYTES = 250_000;
export const isRole = (v: unknown): v is TeamRole => v === 'work' || v === 'meas' || v === 'both';
