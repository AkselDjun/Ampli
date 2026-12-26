import type { CrewDoc, InvitePage, TeamOp, TeamReply } from '../core/teamtypes';
import type { TeamRole } from '../core/team';
import { INVITE_DAYS } from '../core/teamtypes';
import { newLive } from '../core/live';
import { cloudHand, readCloud } from '../store/cloudstate';
import { editObject, editTeam, openTeam } from '../store/teambox';
import type { CloudCode } from './rest';
import { hurryTeam } from './teamsync';
import type { Ask } from './talk';
import { failOf, talk, whoIs } from './talk';

export type TeamFail = CloudCode | 'used';
export type Done<T> = { ok: true; value: T } | { ok: false; code: TeamFail };

export type Joined = 'ok' | 'in' | 'own';

const DAY = 86_400_000;

export function pullTeam(): void {
  hurryTeam();
  void cloudHand()?.flush();
}

async function run<T>(work: (send: (m: TeamOp) => Promise<TeamReply>, uid: string, ask: Ask) => Promise<T>): Promise<Done<T>> {
  try {
    const value = await talk(async ask => {
      const uid = await whoIs(ask);
      return work(m => ask({ do: 'team', uid, m }) as Promise<TeamReply>, uid, ask);
    });
    pullTeam();
    return { ok: true, value };
  } catch (e) {
    return { ok: false, code: failOf(e) };
  }
}

export const nameTeam = (name: string): Promise<Done<null>> => run(async (send, uid) => {
  await send({ op: 'setup', name });
  await editTeam(uid, m => ({ ...m, lead: { people: [], invites: [], objects: [], ...m.lead, name } }));
  return null;
});

export const invite = (role: TeamRole, team: string, by: string, now = Date.now()): Promise<Done<string>> => run(async (send, uid) => {
  const code = newLive().id;
  const till = now + INVITE_DAYS * DAY;
  await send({ op: 'invite', code, role, till, team, by });
  await editTeam(uid, m => ({ ...m, lead: m.lead && { ...m.lead, invites: [...m.lead.invites, { code, role, till }] } }));
  return code;
});

export const cancelInvite = (code: string): Promise<Done<null>> => run(async (send, uid) => {
  await send({ op: 'uninvite', code });
  await editTeam(uid, m => ({ ...m, lead: m.lead && { ...m.lead, invites: m.lead.invites.filter(x => x.code !== code) } }));
  return null;
});

export const setRole = (member: string, role: TeamRole): Promise<Done<null>> => run(async (send, uid) => {
  await send({ op: 'role', member, role });
  await editTeam(uid, m => ({ ...m, lead: m.lead && { ...m.lead, people: m.lead.people.map(x => (x.uid === member ? { ...x, role } : x)) } }));
  return null;
});

export const removePerson = (member: string): Promise<Done<null>> => run(async (send, uid) => {
  await send({ op: 'remove', member });
  await editTeam(uid, m => ({ ...m, lead: m.lead && { ...m.lead, people: m.lead.people.filter(x => x.uid !== member) } }));
  return null;
});

export async function lookInvite(lead: string, code: string): Promise<Done<InvitePage | null>> {
  try {
    return { ok: true, value: await talk(ask => ask({ do: 'invite', lead, code }) as Promise<InvitePage | null>) };
  } catch (e) {
    return { ok: false, code: failOf(e) };
  }
}

export async function joinTeam(lead: string, code: string, role: TeamRole, name: string): Promise<Done<Joined>> {
  const r = await run(async (send, uid): Promise<Joined> => {
    if (uid === lead) return 'own';
    const seated = async () => (await send({ op: 'crews' }) as CrewDoc[]).some(c => c.lead === lead);
    if ((await openTeam(uid)).crews.some(c => c.lead === lead) && await seated()) return 'in';
    try {
      return await send({ op: 'join', lead, code, role, name }) === 'ok' ? 'ok' : 'in';
    } catch (e) {
      if (failOf(e) === 'denied' && await seated()) return 'in';
      throw e;
    }
  });
  return !r.ok && r.code === 'denied' ? { ok: false, code: 'used' } : r;
}

export const leaveTeam = (lead: string): Promise<Done<null>> => run(async (send, uid) => {
  await send({ op: 'leave', lead });
  for (const o of (await openTeam(uid)).objects) if (o.lead === lead) await editObject(uid, lead, o.id, () => null);
  await editTeam(uid, m => ({ ...m, crews: m.crews.filter(c => c.lead !== lead) }));
  return null;
});

export async function closeForCrew(id: string): Promise<void> {
  const uid = readCloud()?.uid;
  if (!uid) return;
  await editTeam(uid, m => ({ ...m, close: [...m.close.filter(x => x !== id), id] }));
  pullTeam();
}
