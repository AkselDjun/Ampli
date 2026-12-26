import type { Project } from '../core/types';
import type { CrewDoc, LeadDoc, MarksDoc, SharedCopy, TeamOp, TeamReply } from '../core/teamtypes';
import type { TeamMark, TeamShare } from '../core/team';
import type { RawMark } from '../core/teamwork';
import type { MarksOf } from '../store/teammarks';
import type { CrewObject, TeamBox } from '../store/teambox';
import type { Port } from './port';
import { COPY_MAX_BYTES } from '../core/teamtypes';
import { normMarks } from '../core/team';
import { mayMark, teamCopy } from '../core/teamwork';
import { SCHEMA, isNewer } from '../core/migrate';
import { normProject } from '../core/project';
import { applyMarks, newestMarks } from '../store/teammarks';
import { editObject, editTeam, openTeam } from '../store/teambox';

export type TeamNews =
  | { k: 'marks'; id: string; project: string; who: string; n: number }
  | { k: 'say'; id: string; project: string; who: string; text: string }
  | { k: 'object'; lead: string; id: string; project: string }
  | { k: 'tasks'; lead: string; id: string; project: string; n: number }
  | { k: 'reply'; lead: string; id: string; project: string; text: string }
  | { k: 'refused'; project: string; lost: number }
  | { k: 'gone'; project: string; lost: number };

export interface TeamIo {
  ask: Port['ask'];
  list: () => Project[];
  base: () => Record<string, number>;
  edit: (id: string, run: (p: Project) => Project) => void;
  name: () => string;
  tell: (n: TeamNews) => void;
  now: () => number;
}

export const TEAM_GAP_MS = 45_000;
const TRIES = 3;

let urgent = true;
let pulled = 0;
let owner = '';
const seen = new Map<string, { marked: string; marks: Record<string, TeamMark> }>();

export const hurryTeam = (): void => { urgent = true; };

export function resetTeamSync(): void {
  urgent = true;
  pulled = 0;
  owner = '';
  seen.clear();
}

class Stop extends Error {}

const hash = (s: string): string => {
  let a = 5381;
  let b = 52711;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = (a * 33) ^ c;
    b = (b * 33) ^ c;
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36) + s.length.toString(36);
};

const rawOf = (data: string): Record<string, RawMark> => {
  try {
    return normMarks(JSON.parse(data));
  } catch (e) {
    void e;
    return {};
  }
};

export const marksOf = (docs: readonly MarksDoc[]): MarksOf[] => docs.map(d => ({ by: d.by, role: d.role, marks: rawOf(d.data) }));

const newerThan = <T extends RawMark>(marks: Record<string, T>, than: Record<string, RawMark> | undefined): Record<string, T> =>
  Object.fromEntries(Object.entries(marks).filter(([k, m]) => m.at > (than?.[k]?.at ?? 0)));

export function readCopy(data: string): Project | null {
  try {
    const o: unknown = JSON.parse(data);
    return isNewer(o) ? null : normProject(o, true);
  } catch (e) {
    void e;
    return null;
  }
}

const teamIn = (data: string): TeamShare | undefined => {
  try {
    return (JSON.parse(data) as { team?: TeamShare }).team;
  } catch (e) {
    void e;
    return undefined;
  }
};

export async function syncTeam(uid: string, io: TeamIo): Promise<void> {
  if (owner !== uid) {
    resetTeamSync();
    owner = uid;
  }
  const send = async <T extends TeamReply>(m: TeamOp): Promise<T> => {
    const r = await io.ask({ do: 'team', uid, m });
    if (!r.ok) throw new Stop(r.code);
    return r.value as T;
  };
  const box = await openTeam(uid);
  const due = urgent || io.now() - pulled >= TEAM_GAP_MS;
  let lead: LeadDoc | null = box.lead;
  let crews: CrewDoc[] | null = null;
  if (due) {
    urgent = false;
    [lead, crews] = await Promise.all([send<LeadDoc | null>({ op: 'lead' }), send<CrewDoc[]>({ op: 'crews' })]);
    pulled = io.now();
    const got = lead;
    const mine = crews.map(({ objects, ...c }) => {
      void objects;
      return c;
    });
    await editTeam(uid, m => ({ ...m, lead: got, crews: mine, at: io.now() }));
  }
  if (lead) await syncLead(uid, lead, due, box, io, send);
  if (crews) for (const c of crews) await pullCrew(uid, c, io, send);
  if (crews) await dropLost(uid, crews, io);
  for (const o of (await openTeam(uid)).objects) if (Object.keys(o.mine).length) await sendMarks(uid, o, io, send);
}

type Send = <T extends TeamReply>(m: TeamOp) => Promise<T>;

function people(p: Project, lead: LeadDoc, me: string): Project {
  const { team } = p;
  if (!team) return p;
  const who = team.who.filter(id => lead.people.some(x => x.uid === id));
  const names = { ...team.names, ...Object.fromEntries(lead.people.filter(x => who.includes(x.uid)).map(x => [x.uid, x.name])), ...(me ? { '': me } : {}) };
  const same = who.length === team.who.length && Object.entries(names).every(([k, v]) => team.names[k] === v);
  return same ? p : { ...p, team: { ...team, who, names } };
}

async function syncLead(uid: string, lead: LeadDoc, due: boolean, box: TeamBox, io: TeamIo, send: Send): Promise<void> {
  if (due) {
    for (const p of io.list()) if (p.team?.who.length && people(p, lead, io.name()) !== p) io.edit(p.id, q => people(q, lead, io.name()));
  }
  for (const o of lead.objects) {
    const p = io.list().find(x => x.id === o.id);
    if (!p?.team || !o.marked) continue;
    let known = seen.get(o.id);
    if (known?.marked !== o.marked) {
      const docs = await send<MarksDoc[] | null>({ op: 'marks', lead: uid, id: o.id });
      known = { marked: o.marked, marks: newestMarks(marksOf(docs ?? [])) };
      seen.set(o.id, known);
    }
    const { marks } = known;
    if (applyMarks(p, marks) === p) continue;
    io.edit(o.id, q => applyMarks(q, marks));
    news(p, newerThan(marks, p.team.marks), lead, io);
  }
  const base = io.base();
  for (const p of io.list()) {
    if (p.sample || base[p.id] !== p.updated || !p.team) continue;
    const there = lead.objects.find(o => o.id === p.id);
    if (!p.team.who.length || p.archived) {
      if ((there && p.updated >= there.updated) || box.pub[p.id]) await close(uid, p.id, send);
      continue;
    }
    const copy = teamCopy(p);
    const mark = hash(SCHEMA + JSON.stringify({ ...copy, updated: 0 }));
    if (box.pub[p.id] === mark && (there || !due)) continue;
    const data = JSON.stringify(copy);
    if (new TextEncoder().encode(data).length > COPY_MAX_BYTES) continue;
    if (await send({ op: 'share', id: p.id, who: p.team.who, data, updated: p.updated }) === 'ok') await editTeam(uid, m => ({ ...m, pub: { ...m.pub, [p.id]: mark } }));
  }
  for (const id of box.close) await close(uid, id, send);
}

async function close(uid: string, id: string, send: Send): Promise<void> {
  await send({ op: 'close', id });
  seen.delete(id);
  await editTeam(uid, m => {
    const { [id]: _, ...pub } = m.pub;
    void _;
    return { ...m, pub, close: m.close.filter(x => x !== id), lead: m.lead && { ...m.lead, objects: m.lead.objects.filter(o => o.id !== id) } };
  });
}

function news(p: Project, fresh: Record<string, TeamMark>, lead: LeadDoc, io: TeamIo): void {
  const nameOf = (id: string): string => lead.people.find(x => x.uid === id)?.name ?? p.team?.names[id] ?? 'Бригада';
  const rest = Object.entries(fresh).filter(([k]) => !k.startsWith('say:'));
  for (const [k, m] of Object.entries(fresh)) if (k.startsWith('say:') && m.v) io.tell({ k: 'say', id: p.id, project: p.name, who: nameOf(m.by), text: m.v });
  for (const by of new Set(rest.map(([, m]) => m.by))) io.tell({ k: 'marks', id: p.id, project: p.name, who: nameOf(by), n: rest.filter(([, m]) => m.by === by).length });
}

async function pullCrew(uid: string, crew: CrewDoc, io: TeamIo, send: Send): Promise<void> {
  const { lead } = crew;
  const have = (await openTeam(uid)).objects.filter(o => o.lead === lead);
  for (const o of crew.objects) {
    const was = have.find(x => x.id === o.id);
    if (was?.updated === o.updated && was.marked === o.marked && !was.newer) continue;
    const copy = was?.updated === o.updated && !was.newer ? null : await send<SharedCopy | null>({ op: 'object', lead, id: o.id });
    const docs = o.marked && (o.marked !== was?.marked) ? await send<MarksDoc[] | null>({ op: 'marks', lead, id: o.id }) : null;
    if (!was && !copy) continue;
    const p = copy && readCopy(copy.data);
    const newer = !!copy && !p;
    await editObject(uid, lead, o.id, now => ({
      lead,
      id: o.id,
      updated: copy?.updated ?? now?.updated ?? o.updated,
      marked: o.marked,
      data: copy && !newer ? copy.data : now?.data ?? '',
      newer,
      marks: newerThan(docs ? newestMarks(marksOf(docs)) : now?.marks ?? {}, p?.team?.marks),
      mine: now?.mine ?? {}
    }));
    if (p) tellCrew(uid, lead, p, was ? teamIn(was.data) : undefined, !was, io);
  }
}

function tellCrew(uid: string, lead: string, p: Project, was: TeamShare | undefined, first: boolean, io: TeamIo): void {
  const at = { lead, id: p.id, project: p.name };
  if (first) {
    io.tell({ k: 'object', ...at });
    return;
  }
  const n = (p.team?.tasks ?? []).filter(t => (!t.who || t.who === uid) && !was?.tasks?.some(x => x.id === t.id)).length;
  if (n) io.tell({ k: 'tasks', ...at, n });
  for (const x of p.team?.says ?? []) if (x.by === uid && x.re && was?.says?.find(y => y.id === x.id)?.re !== x.re) io.tell({ k: 'reply', ...at, text: x.re });
}

async function drop(uid: string, o: CrewObject, io: TeamIo): Promise<void> {
  await editObject(uid, o.lead, o.id, () => null);
  io.tell({ k: 'gone', project: readCopy(o.data)?.name ?? 'Объект', lost: Object.keys(o.mine).length });
}

async function dropLost(uid: string, crews: CrewDoc[], io: TeamIo): Promise<void> {
  for (const o of (await openTeam(uid)).objects) if (!crews.find(c => c.lead === o.lead)?.objects.some(x => x.id === o.id)) await drop(uid, o, io);
}

async function sendMarks(uid: string, from: CrewObject, io: TeamIo, send: Send): Promise<void> {
  const { lead, id } = from;
  for (let i = 0; i < TRIES; i++) {
    const docs = await send<MarksDoc[] | null>({ op: 'marks', lead, id });
    const now = (await openTeam(uid)).objects.find(o => o.lead === lead && o.id === id);
    const role = (await openTeam(uid)).crews.find(c => c.lead === lead)?.role;
    if (!now || !role) return;
    if (!docs) {
      await drop(uid, now, io);
      return;
    }
    const own = docs.find(d => d.by === uid);
    const kept = newerThan(own ? rawOf(own.data) : {}, teamIn(now.data)?.marks);
    const all = [...Object.entries(kept), ...Object.entries(newerThan(now.mine, kept))].map(([k, { v, at }]): [string, RawMark] => [k, { v, at }]);
    const plain = Object.fromEntries(all.filter(([k]) => mayMark(role, k)));
    const refused = new Set(all.filter(([k]) => !mayMark(role, k)).map(([k]) => k));
    const done = await send({ op: 'mark', lead, id, role, data: JSON.stringify(plain), rev: own?.rev ?? '' });
    if (done !== 'ok') continue;
    const sent = now.mine;
    await editObject(uid, lead, id, o => o && {
      ...o,
      marks: Object.fromEntries(Object.entries({ ...o.marks, ...Object.fromEntries(Object.entries(newerThan(sent, o.marks)).map(([k, m]) => [k, { ...m, by: uid }])) }).filter(([k, m]) => m.by !== uid || !refused.has(k))),
      mine: Object.fromEntries(Object.entries(o.mine).filter(([k, m]) => m.at > (sent[k]?.at ?? 0)))
    });
    if (refused.size) io.tell({ k: 'refused', project: readCopy(now.data)?.name ?? 'Объект', lost: refused.size });
    return;
  }
}
