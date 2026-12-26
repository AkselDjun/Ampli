import { beforeEach, expect, it, vi } from 'vitest';
import { authOf, connect, login, port } from '../signedin';
import { invite, joinTeam, nameTeam, removePerson } from '../../cloud/team';
import { TEAM_GAP_MS, resetTeamSync, syncTeam } from '../../cloud/teamsync';
import { dropTeams, openTeam } from '../../store/teambox';
import { fakeFirestore, fetchFrom } from '../firestore';

vi.mock('../../account/session', () => ({ auth: authOf }));

const db = fakeFirestore();
const net = fetchFrom(db);
const byUid = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => {
  const token = init.headers.authorization?.replace('Bearer ', '');
  const uid = token && (JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { sub: string }).sub;
  return net(url, { ...init, headers: uid ? { authorization: 'Bearer ' + uid } : {} });
};
let clock = 1;
const sync = () => syncTeam('ivan', { ask: port.ask, list: () => [], base: () => ({}), edit: () => undefined, name: () => 'Иван', tell: () => undefined, now: () => { clock += TEAM_GAP_MS; return clock; } });
const seats = (): string[] => [...db.docs.keys()].filter(k => k.includes('/teams/anna/members/')).map(k => k.split('/').pop() ?? '');
const inviteBy = async (): Promise<string> => {
  login('anna');
  const r = await invite('both', 'Ток', 'Анна');
  if (!r.ok) throw new Error(r.code);
  return r.value;
};

beforeEach(async () => {
  await connect(byUid);
  db.docs.clear();
  await dropTeams();
  resetTeamSync();
});

it('убранный по ошибке участник вступает снова по новому приглашению', async () => {
  login('anna');
  await nameTeam('Ток');
  const first = await inviteBy();
  login('ivan');
  expect(await joinTeam('anna', first, 'both', 'Иван')).toEqual({ ok: true, value: 'ok' });
  await sync();
  expect(seats()).toEqual(['ivan']);
  expect((await openTeam('ivan')).crews).toHaveLength(1);
  login('anna');
  expect(await removePerson('ivan')).toMatchObject({ ok: true });
  expect(seats()).toEqual([]);
  const second = await inviteBy();
  login('ivan');
  const r = await joinTeam('anna', second, 'both', 'Иван');
  expect(seats(), JSON.stringify(r)).toEqual(['ivan']);
});

it('повторное вступление после потерянного ответа говорит, что человек уже в бригаде', async () => {
  login('anna');
  await nameTeam('Ток');
  const code = await inviteBy();
  login('ivan');
  let lost = true;
  await connect(async (url, init) => {
    const r = await byUid(url, init);
    if (!lost || !init.body?.includes('/invites/')) return r;
    lost = false;
    throw new TypeError('network');
  });
  login('ivan');
  expect(await joinTeam('anna', code, 'both', 'Иван')).toEqual({ ok: false, code: 'offline' });
  expect(seats()).toEqual(['ivan']);
  expect(await joinTeam('anna', code, 'both', 'Иван')).toEqual({ ok: true, value: 'in' });
});

it('чужое использованное приглашение по-прежнему не пускает', async () => {
  login('anna');
  await nameTeam('Ток');
  const code = await inviteBy();
  login('ivan');
  expect(await joinTeam('anna', code, 'both', 'Иван')).toEqual({ ok: true, value: 'ok' });
  login('petr');
  expect(await joinTeam('anna', code, 'both', 'Пётр')).toEqual({ ok: false, code: 'used' });
});
