import type { CrewDoc, InvitePage, LeadDoc, MarksDoc, SharedCopy, SharedObject, TeamInvite, TeamOp, TeamPerson, TeamReply } from '../core/teamtypes';
import type { TeamRole } from '../core/team';
import { isRole } from '../core/teamtypes';
import { SCHEMA } from '../core/migrate';
import { CloudError, alive, ask, call, codeOf, faultOf, root } from './rest';
import type { Doc, Value, Who } from './rest';
import { get, time } from './liverest';

const PAGE = 100;
const TRIES = 3;

const enc = encodeURIComponent;
const teamOf = (lead: string): string => root() + '/teams/' + enc(lead);
const objectOf = (lead: string, id: string): string => teamOf(lead) + '/objects/' + enc(id);
const seat = (uid: string, lead: string): string => root() + '/users/' + enc(uid) + '/teams/' + enc(lead);
const urlOf = (name: string): string => name.split('/').map((x, i) => (i > 4 ? enc(x) : x)).join('/');

const str = (s: string): Value => ({ stringValue: s });
const int = (n: number): Value => ({ integerValue: String(n) });
const stamp = (field = 'at') => [{ fieldPath: field, setToServerValue: 'REQUEST_TIME' }];
const lastOf = (d: Doc): string => {
  try {
    return decodeURIComponent(d.name.split('/').pop() ?? '');
  } catch (e) {
    void e;
    return '';
  }
};
const text = (d: Doc | null, f: string): string => d?.fields?.[f]?.stringValue ?? '';
const roleIn = (d: Doc | null): TeamRole => {
  const r = text(d, 'role');
  return isRole(r) ? r : 'work';
};

const write = async (who: Who, writes: object[]): Promise<'ok' | 'stale'> => {
  const { status, json } = await call(who, root() + ':commit', { writes });
  if (status === 200) return 'ok';
  const fault = faultOf(json);
  if (status === 409 || fault.error?.status === 'FAILED_PRECONDITION') return 'stale';
  throw new CloudError(codeOf(status, fault));
};

async function query(who: Who, parent: string, collectionId: string, fields: string[], where?: object): Promise<Doc[]> {
  const out: Doc[] = [];
  let after = '';
  for (;;) {
    const rows = await ask(who, urlOf(parent) + ':runQuery', {
      structuredQuery: {
        select: { fields: fields.map(fieldPath => ({ fieldPath })) },
        from: [{ collectionId }],
        ...(where ? { where } : {}),
        orderBy: [{ field: { fieldPath: '__name__' } }],
        ...(after ? { startAt: { values: [{ referenceValue: after }], before: false } } : {}),
        limit: PAGE
      }
    }) as { document?: Doc }[];
    const got = rows.flatMap(r => (r.document ? [r.document] : []));
    out.push(...got);
    if (got.length < PAGE) return out;
    after = got[got.length - 1].name;
  }
}

const objectInfo = (d: Doc): SharedObject => ({ id: lastOf(d), updated: Number(d.fields?.updated?.integerValue) || 0, marked: d.fields?.marked?.timestampValue ?? '' });
const LIGHT = ['updated', 'marked'];

async function lead(who: Who): Promise<LeadDoc | null> {
  const at = teamOf(who.uid);
  const team = await get(who, urlOf(at));
  if (!team) return null;
  const [people, invites, objects] = await Promise.all([query(who, at, 'members', ['name', 'role']), query(who, at, 'invites', ['role', 'till']), query(who, at, 'objects', LIGHT)]);
  return {
    name: text(team, 'name'),
    people: people.map((d): TeamPerson => ({ uid: lastOf(d), name: text(d, 'name'), role: roleIn(d) })),
    invites: invites.map((d): TeamInvite => ({ code: lastOf(d), role: roleIn(d), till: time(d.fields?.till) ?? 0 })),
    objects: objects.map(objectInfo)
  };
}

async function crew(who: Who, lead: string): Promise<CrewDoc | null> {
  const at = teamOf(lead);
  const me = await get(who, urlOf(at + '/members/' + enc(who.uid)));
  if (!me) return null;
  try {
    const [team, objects] = await Promise.all([
      get(who, urlOf(at)),
      query(who, at, 'objects', LIGHT, { fieldFilter: { field: { fieldPath: 'who' }, op: 'ARRAY_CONTAINS', value: str(who.uid) } })
    ]);
    return { lead, name: text(team, 'name'), role: roleIn(me), me: text(me, 'name'), objects: objects.map(objectInfo) };
  } catch (e) {
    if (e instanceof CloudError && e.code === 'denied') return null;
    throw e;
  }
}

const seats = (who: Who): Promise<Doc[]> => query(who, root() + '/users/' + enc(who.uid), 'teams', ['at']);

async function crews(who: Who): Promise<CrewDoc[]> {
  const all = (await seats(who)).map(lastOf);
  const got = await Promise.all(all.map(id => crew(who, id)));
  const lost = all.filter((_, i) => !got[i]);
  if (lost.length) await write(who, lost.map(id => ({ delete: seat(who.uid, id) })));
  return got.filter(c => c !== null);
}

async function share(who: Who, m: Extract<TeamOp, { op: 'share' }>): Promise<'ok' | 'stale'> {
  const name = objectOf(who.uid, m.id);
  for (let i = 0; i < TRIES; i++) {
    const now = await get(who, urlOf(name) + '?mask.fieldPaths=updated');
    if (now && (Number(now.fields?.updated?.integerValue) || 0) > m.updated) return 'stale';
    const done = await write(now ? who : await alive(who), [{
      update: { name, fields: { who: { arrayValue: { values: m.who.map(str) } }, data: str(m.data), updated: int(m.updated), schema: int(SCHEMA) } },
      updateMask: { fieldPaths: ['who', 'data', 'updated', 'schema'] },
      updateTransforms: stamp(),
      currentDocument: now ? { updateTime: now.updateTime } : { exists: false }
    }]);
    if (done === 'ok') return 'ok';
  }
  throw new CloudError('busy');
}

async function close(who: Who, id: string): Promise<'ok'> {
  const name = objectOf(who.uid, id);
  const marks = await query(who, name, 'marks', ['at']);
  await write(who, [{ delete: name }, ...marks.map(d => ({ delete: d.name }))]);
  return 'ok';
}

async function object(who: Who, lead: string, id: string): Promise<SharedCopy | null> {
  const d = await get(who, urlOf(objectOf(lead, id)));
  return d && { ...objectInfo(d), id, data: text(d, 'data'), schema: Number(d.fields?.schema?.integerValue) || 0 };
}

async function marks(who: Who, lead: string, id: string): Promise<MarksDoc[] | null> {
  const { status, json } = await call(who, urlOf(objectOf(lead, id)) + '/marks?pageSize=' + PAGE);
  if (status === 403 || status === 404) return null;
  if (status !== 200) throw new CloudError(codeOf(status, faultOf(json)));
  return ((json as { documents?: Doc[] }).documents ?? []).map(d => ({ by: lastOf(d), role: roleIn(d), data: text(d, 'data'), rev: d.updateTime ?? '' }));
}

const mark = (who: Who, m: Extract<TeamOp, { op: 'mark' }>): Promise<'ok' | 'stale'> => {
  const name = objectOf(m.lead, m.id);
  return write(who, [
    {
      update: { name: name + '/marks/' + enc(who.uid), fields: { role: str(m.role), data: str(m.data) } },
      updateTransforms: stamp(),
      currentDocument: m.rev ? { updateTime: m.rev } : { exists: false }
    },
    { update: { name, fields: {} }, updateMask: { fieldPaths: [] }, updateTransforms: stamp('marked'), currentDocument: { exists: true } }
  ]);
};

const join = (who: Who, m: Extract<TeamOp, { op: 'join' }>): Promise<'ok' | 'stale'> => write(who, [
  { update: { name: teamOf(m.lead) + '/members/' + enc(who.uid), fields: { name: str(m.name), role: str(m.role), code: str(m.code) } }, updateTransforms: stamp(), currentDocument: { exists: false } },
  { delete: teamOf(m.lead) + '/invites/' + m.code },
  { update: { name: seat(who.uid, m.lead), fields: {} }, updateTransforms: stamp() }
]);

export async function lookInvite(lead: string, code: string): Promise<InvitePage | null> {
  const d = await get(null, urlOf(teamOf(lead)) + '/invites/' + code);
  return d && { team: text(d, 'team'), by: text(d, 'by'), role: roleIn(d), till: time(d.fields?.till) ?? 0 };
}

export async function teamWork(who: Who, m: TeamOp): Promise<TeamReply> {
  const at = teamOf(who.uid);
  switch (m.op) {
    case 'lead': return lead(who);
    case 'crews': return crews(who);
    case 'setup': return write(who, [{ update: { name: at, fields: { name: str(m.name) } }, updateTransforms: stamp() }]);
    case 'invite': return write(who, [{ update: { name: at + '/invites/' + m.code, fields: { role: str(m.role), team: str(m.team), by: str(m.by), till: { timestampValue: new Date(m.till).toISOString() } } }, updateTransforms: stamp(), currentDocument: { exists: false } }]);
    case 'uninvite': return write(who, [{ delete: at + '/invites/' + m.code }]);
    case 'role': return write(who, [{ update: { name: at + '/members/' + enc(m.member), fields: { role: str(m.role) } }, updateMask: { fieldPaths: ['role'] }, currentDocument: { exists: true } }]);
    case 'remove': return write(who, [{ delete: at + '/members/' + enc(m.member) }]);
    case 'share': return share(who, m);
    case 'close': return close(who, m.id);
    case 'object': return object(who, m.lead, m.id);
    case 'marks': return marks(who, m.lead, m.id);
    case 'mark': return mark(who, m);
    case 'join': return join(who, m);
    case 'leave': return write(who, [{ delete: teamOf(m.lead) + '/members/' + enc(who.uid) }, { delete: seat(who.uid, m.lead) }]);
  }
}

export async function wipeTeams(who: Who): Promise<void> {
  const at = teamOf(who.uid);
  const all: string[] = [];
  for (const d of await query(who, at, 'objects', ['updated'])) all.push(...(await query(who, d.name, 'marks', ['at'])).map(x => x.name), d.name);
  for (const part of ['members', 'invites']) all.push(...(await query(who, at, part, ['role'])).map(d => d.name));
  all.push(at);
  for (const id of (await seats(who)).map(lastOf)) all.push(teamOf(id) + '/members/' + enc(who.uid), seat(who.uid, id));
  for (let i = 0; i < all.length; i += PAGE) await ask(who, root() + ':commit', { writes: all.slice(i, i + PAGE).map(name => ({ delete: name })) });
}
