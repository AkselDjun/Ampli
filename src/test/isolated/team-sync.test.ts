import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CloudAsk, CloudReply } from '../../cloud/protocol';
import type { Project } from '../../core/types';
import type { TeamRole } from '../../core/team';
import type { TeamIo, TeamNews } from '../../cloud/teamsync';
import type { TeamBox } from '../../store/teambox';
import { CloudError } from '../../cloud/rest';
import { lookInvite, teamWork, wipeTeams } from '../../cloud/teamrest';
import { TEAM_GAP_MS, hurryTeam, readCopy, resetTeamSync, syncTeam } from '../../cloud/teamsync';
import { closeTeamBox, dropTeams, editObject, editTeam, openTeam, teamBox } from '../../store/teambox';
import { hasTeam } from '../../store/teamflag';
import { crewView } from '../../store/teammarks';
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
const boxOf = (uid: string): Promise<TeamBox> => openTeam(uid);

beforeEach(async () => {
  vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'ampli-test.firebaseapp.com');
  db = fakeFirestore();
  vi.stubGlobal('fetch', fetchFrom(db));
  clock = T;
  news = [];
  down = false;
  resetTeamSync();
  closeTeamBox();
  await crewOf();
});

describe('an object shared with the crew', () => {
  it('reaches the member without the client and money', async () => {
    const anna = device('anna', [flat()]);
    await anna.run();
    expect(anna.list[0].team?.names).toEqual({ '': 'Анна', ivan: 'Иван' });
    anna.saved();
    await anna.run();
    await device('ivan').run();
    const box = await boxOf('ivan');
    expect(box.crews).toEqual([{ lead: 'anna', name: 'Ток', role: 'both', me: 'Иван' }]);
    expect(box.objects).toHaveLength(1);
    const p = readCopy(box.objects[0].data);
    expect(p?.lines).toHaveLength(anna.list[0].lines.length);
    expect(box.objects[0].data).not.toContain('Петров');
    expect(news).toEqual([{ k: 'object', lead: 'anna', id: anna.list[0].id, project: 'Квартира' }]);
    expect(hasTeam()).toBe(true);
  });

  it('is not sent again when only money has changed', async () => {
    const anna = device('anna', [flat()]);
    await anna.run();
    anna.saved();
    await anna.run();
    const at = () => [...db.docs.values()].find(d => d.name.includes('/objects/'))?.updateTime;
    const was = at();
    anna.list = anna.list.map(p => ({ ...p, updated: p.updated + 5, client: 'Другой', extras: [{ id: 'x', name: 'Перенос', qty: 1, unit: 'шт', price: 5 }] }));
    anna.saved();
    await anna.run();
    expect(at()).toBe(was);
    anna.list = anna.list.map(p => ({ ...p, updated: p.updated + 5, name: 'Квартира на Мира' }));
    anna.saved();
    await anna.run();
    expect(at()).not.toBe(was);
  });

  it('waits until the project itself is in the account', async () => {
    const anna = device('anna', [flat()]);
    anna.base = {};
    await anna.run();
    expect([...db.docs.keys()].some(k => k.includes('/objects/'))).toBe(false);
  });
});

describe('marks from the object', () => {
  const start = async () => {
    const anna = device('anna', [flat()]);
    await anna.run();
    anna.saved();
    await anna.run();
    const ivan = device('ivan');
    await ivan.run();
    news = [];
    return { anna, ivan, id: anna.list[0].id, line: anna.list[0].lines[0].id };
  };

  it('come to the leader and stay in the project', async () => {
    const { anna, ivan, line } = await start();
    await put('ivan', { ['meas:' + line + ':zs']: '0,42', 'task:t1': 'done', 'say:s1': 'Нет гребёнки' });
    await ivan.run();
    expect((await boxOf('ivan')).objects[0].mine).toEqual({});
    await anna.run();
    const p = anna.list[0];
    expect(p.lines[0].meas?.zs).toBe('0,42');
    expect(p.team?.marks?.['task:t1']).toMatchObject({ v: 'done', by: 'ivan' });
    expect(p.team?.says).toMatchObject([{ id: 's1', text: 'Нет гребёнки', by: 'ivan' }]);
    expect(news).toEqual([
      { k: 'say', id: p.id, project: 'Квартира', who: 'Иван', text: 'Нет гребёнки' },
      { k: 'marks', id: p.id, project: 'Квартира', who: 'Иван', n: 2 }
    ]);
    const before = p.updated;
    await anna.run();
    expect(anna.list[0].updated).toBe(before);
  });

  it('are kept on the phone until there is a connection', async () => {
    const { ivan, line } = await start();
    await put('ivan', { ['meas:' + line + ':zs']: '0,5' });
    down = true;
    await expect(ivan.run()).rejects.toThrow();
    expect(Object.keys((await boxOf('ivan')).objects[0].mine)).toHaveLength(1);
    down = false;
    await ivan.run();
    expect((await boxOf('ivan')).objects[0].mine).toEqual({});
  });

  it('are applied again if the project on the device lost them', async () => {
    const { anna, ivan } = await start();
    await put('ivan', { 'check:marks': '1' });
    await ivan.run();
    const old = anna.list;
    await anna.run();
    expect(anna.list[0].checks?.marks).toBe(true);
    anna.list = old.map(p => ({ ...p, updated: p.updated + 9 }));
    await anna.run();
    expect(anna.list[0].checks?.marks).toBe(true);
  });

  it('are seen by another member before the leader opens the app', async () => {
    await crewOf('meas', 'petr-7', 'Пётр');
    const p0 = flat();
    const anna = device('anna', [{ ...p0, team: { ...p0.team, who: ['ivan', 'petr-7'], names: {} } }]);
    await anna.run();
    anna.saved();
    await anna.run();
    const ivan = device('ivan');
    const petr = device('petr-7');
    await ivan.run();
    await petr.run();
    await put('ivan', { 'check:marks': '1' });
    await ivan.run();
    await petr.run();
    const o = (await boxOf('petr-7')).objects[0];
    const p = readCopy(o.data);
    expect(p && crewView(p, o, 'petr-7').checks?.marks).toBe(true);
    expect(p && crewView(p, o, 'petr-7').team?.marks?.['check:marks'].by).toBe('ivan');
  });

  it('from two devices of one person are joined', async () => {
    const { anna, ivan, id } = await start();
    await put('ivan', { 'check:marks': '1' });
    await ivan.run();
    await editObject('ivan', 'anna', id, o => o && { ...o, marks: {}, mine: { 'check:pe': { v: '1', at: clock } } });
    await ivan.run();
    await anna.run();
    expect(anna.list[0].checks).toMatchObject({ marks: true, pe: true });
  });

  it('outside the role are not taken', async () => {
    const { anna, ivan, line } = await start();
    await teamWork(who('anna'), { op: 'role', member: 'ivan', role: 'work' });
    await ivan.run();
    await put('ivan', { ['meas:' + line + ':zs']: '9', 'pre:tags': '1' });
    await ivan.run();
    await anna.run();
    expect(anna.list[0].lines[0].meas?.zs).toBeUndefined();
    expect(anna.list[0].walk?.checks?.tags).toBe(true);
  });

  it('tells the member about new tasks and answers', async () => {
    const { anna, ivan } = await start();
    await put('ivan', { 'say:s1': 'Где ключи?' });
    await ivan.run();
    await anna.run();
    anna.list = anna.list.map(p => ({ ...p, updated: p.updated + 1, team: p.team && { ...p.team, tasks: [...p.team.tasks ?? [], { id: 't2', text: 'Подписать кабели', who: 'ivan' }, { id: 't3', text: 'Чужая', who: 'petr' }], says: p.team.says?.map(x => ({ ...x, re: 'У соседа' })) } }));
    anna.saved();
    news = [];
    await anna.run();
    await ivan.run();
    expect(news).toEqual([
      { k: 'tasks', lead: 'anna', id: anna.list[0].id, project: 'Квартира', n: 1 },
      { k: 'reply', lead: 'anna', id: anna.list[0].id, project: 'Квартира', text: 'У соседа' }
    ]);
  });
});

describe('the end of access', () => {
  const start = async () => {
    const anna = device('anna', [flat()]);
    await anna.run();
    anna.saved();
    await anna.run();
    const ivan = device('ivan');
    await ivan.run();
    news = [];
    return { anna, ivan };
  };
  const objects = () => [...db.docs.keys()].filter(k => k.includes('/objects/'));

  it('comes when the leader stops sharing, with the last marks taken', async () => {
    const { anna, ivan } = await start();
    await put('ivan', { 'check:marks': '1' });
    await ivan.run();
    anna.list = anna.list.map(p => ({ ...p, updated: p.updated + 1, team: p.team && { ...p.team, who: [] } }));
    anna.saved();
    await anna.run();
    expect(anna.list[0].checks?.marks).toBe(true);
    anna.saved();
    await anna.run();
    expect(objects()).toEqual([]);
    await put('ivan', { 'check:pe': '1' });
    await ivan.run();
    expect((await boxOf('ivan')).objects).toEqual([]);
    expect(news.filter(n => n.k === 'gone')).toEqual([{ k: 'gone', project: 'Квартира', lost: 1 }]);
  });

  it('comes when the project is archived or deleted', async () => {
    const { anna } = await start();
    const { id } = anna.list[0];
    anna.list = anna.list.map(p => ({ ...p, updated: p.updated + 1, archived: 5 }));
    anna.saved();
    await anna.run();
    expect(objects()).toEqual([]);
    anna.list = [];
    await editTeam('anna', m => ({ ...m, close: [id] }));
    await anna.run();
    expect((await boxOf('anna')).close).toEqual([]);
  });

  it('does not close an object that is newer than the project here', async () => {
    const { anna } = await start();
    const { team, ...bare } = anna.list[0];
    void team;
    const other = device('anna', [{ ...bare, updated: 1 }]);
    await editTeam('anna', m => ({ ...m, pub: {} }));
    await other.run();
    expect(objects()).toHaveLength(1);
  });

  it('comes when the member is removed or leaves', async () => {
    const { anna, ivan } = await start();
    await teamWork(who('anna'), { op: 'remove', member: 'ivan' });
    await anna.run();
    expect(anna.list[0].team?.who).toEqual([]);
    expect(anna.list[0].team?.names.ivan).toBe('Иван');
    await ivan.run();
    expect(await boxOf('ivan')).toMatchObject({ crews: [], objects: [] });
    expect(hasTeam()).toBe(false);
  });

  it('comes with the account', async () => {
    await start();
    await wipeTeams(who('ivan'));
    expect([...db.docs.keys()].some(k => k.includes('ivan'))).toBe(false);
    await wipeTeams(who('anna'));
    expect([...db.docs.keys()].filter(k => k.includes('/teams/'))).toEqual([]);
  });
});

describe('an invitation', () => {
  it('works once', async () => {
    await teamWork(who('anna'), { op: 'invite', code: CODE, role: 'work', team: 'Ток', by: 'Анна', till: Date.now() + 1000 });
    expect(await lookInvite('anna', CODE)).toMatchObject({ team: 'Ток', by: 'Анна', role: 'work' });
    await teamWork(who('petr'), { op: 'join', lead: 'anna', code: CODE, name: 'Пётр', role: 'work' });
    expect(await lookInvite('anna', CODE)).toBeNull();
    await expect(teamWork(who('oleg'), { op: 'join', lead: 'anna', code: CODE, name: 'Олег', role: 'work' })).rejects.toThrow('denied');
  });
});

describe('the box on the device', () => {
  it('is asked for only once in a while', async () => {
    let n = 0;
    const io: TeamIo = { ask: m => { n += 1; return askAs('anna')(m); }, list: () => [], base: () => ({}), edit: () => undefined, name: () => '', tell: () => undefined, now: () => clock };
    await syncTeam('anna', io);
    expect(n).toBe(2);
    await syncTeam('anna', io);
    expect(n).toBe(2);
    hurryTeam();
    await syncTeam('anna', io);
    expect(n).toBe(4);
  });

  it('is cleared with the device', async () => {
    await device('ivan').run();
    expect(hasTeam()).toBe(true);
    await dropTeams();
    expect(teamBox()).toBeNull();
    expect(hasTeam()).toBe(false);
    expect((await openTeam('ivan')).crews).toEqual([]);
  });
});
