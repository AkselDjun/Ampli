import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CloudAsk, CloudReply } from '../../cloud/protocol';
import type { Project } from '../../core/types';
import type { TeamRole } from '../../core/team';
import type { TeamIo, TeamNews } from '../../cloud/teamsync';

import { CloudError } from '../../cloud/rest';
import { teamWork } from '../../cloud/teamrest';
import { TEAM_GAP_MS, resetTeamSync, syncTeam } from '../../cloud/teamsync';
import { closeTeamBox, editObject, openTeam } from '../../store/teambox';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { INVITE_DAYS } from '../../core/teamtypes';
import { fakeFirestore, fetchFrom } from '../firestore';

const CODE = 'abcdefghijklmnopqrstuA';
const T = Date.parse('2026-12-23T10:00:00Z');
let db = fakeFirestore();
let clock = T;
let news: TeamNews[] = [];
let down = false;

const who = (uid: string) => ({ uid, token: uid });
const askAs = (uid: string) => async (m: CloudAsk): Promise<CloudReply> => {
  if (down) return { ok: false, code: 'offline' };
  try {
    return m.do === 'team' && m.uid === uid ? { ok: true, value: await teamWork(who(uid), m.m) } : { ok: false, code: 'failed' };
  } catch (e) {
    return { ok: false, code: e instanceof CloudError ? e.code : 'failed' };
  }
};

interface Device { list: Project[]; base: Record<string, number>; run: () => Promise<void>; saved: () => void }

function device(uid: string, list: Project[] = []): Device {
  const d: Device = { list, base: {}, run: () => Promise.resolve(), saved: () => { d.base = Object.fromEntries(d.list.map(p => [p.id, p.updated])); } };
  const io: TeamIo = {
    ask: askAs(uid),
    list: () => d.list,
    base: () => d.base,
    edit: (id, run) => { d.list = d.list.map(p => (p.id === id && run(p) !== p ? { ...run(p), updated: p.updated + 1 } : p)); },
    name: () => 'Анна',
    tell: n => { news.push(n); },
    now: () => clock
  };
  d.run = async () => {
    clock += TEAM_GAP_MS;
    await syncTeam(uid, io);
  };
  d.saved();
  return d;
}

const flat = (): Project => ({ ...newProject({ ...sample(), sample: false, client: 'Петров' }, 'Квартира'), team: { who: ['ivan'], names: {}, tasks: [{ id: 't1', text: 'Собрать щиток' }] } });

async function crewOf(role: TeamRole = 'both', uid = 'ivan', name = 'Иван'): Promise<void> {
  const code = CODE.slice(0, 21) + uid.length;
  await teamWork(who('anna'), { op: 'setup', name: 'Ток' });
  await teamWork(who('anna'), { op: 'invite', code, role, team: 'Ток', by: 'Анна', till: Date.now() + INVITE_DAYS * 86400000 });
  await teamWork(who(uid), { op: 'join', lead: 'anna', code, name, role });
}

const put = async (uid: string, marks: Record<string, string>, at = clock): Promise<void> => {
  const [o] = (await openTeam(uid)).objects;
  return editObject(uid, o.lead, o.id, x => x && { ...x, mine: { ...x.mine, ...Object.fromEntries(Object.entries(marks).map(([k, v]) => [k, { v, at }])) } });
};

beforeEach(async () => {
  vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'ampli-test.firebaseapp.com');
  db = fakeFirestore();
  vi.stubGlobal('fetch', fetchFrom(db));
  clock = T;
  news = [];
  down = false;
  resetTeamSync();
  closeTeamBox();
  await crewOf('meas');
});


afterEach(() => vi.unstubAllGlobals());

const start = async () => {
  const anna = device('anna', [flat()]);
  await anna.run();
  anna.saved();
  await anna.run();
  const ivan = device('ivan');
  await ivan.run();
  news = [];
  return { anna, ivan, line: anna.list[0].lines[0].id };
};

it('участник узнаёт, что замеры, внесённые без связи до смены роли, не приняты', async () => {
  const { anna, ivan, line } = await start();
  await put('ivan', { ['meas:' + line + ':zs']: '0,42' });
  await teamWork(who('anna'), { op: 'role', member: 'ivan', role: 'work' });
  await ivan.run();
  await anna.run();
  expect(anna.list[0].lines[0].meas?.zs).toBeUndefined();
  expect(news).toEqual([{ k: 'refused', project: 'Квартира', lost: 1 }]);
  const [o] = (await openTeam('ivan')).objects;
  expect({ mine: o.mine, marks: o.marks }).toEqual({ mine: {}, marks: {} });
  news = [];
  await ivan.run();
  expect(news).toEqual([]);
});
