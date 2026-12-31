import { useLayoutEffect, useReducer, useState } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CloudAsk, CloudReply } from '../../cloud/protocol';
import type { Project } from '../../core/types';
import type { TeamRole } from '../../core/team';
import type { TeamIo } from '../../cloud/teamsync';
import type { TeamPlace } from '../../ui/CloudSync';
import { CloudError } from '../../cloud/rest';
import { lookInvite, teamWork } from '../../cloud/teamrest';
import { hurryTeam, resetTeamSync, syncTeam } from '../../cloud/teamsync';
import { closeTeamBox, dropTeams, openTeam } from '../../store/teambox';
import { resetCloudView, saveCloud, setCloudHand, setCloudView } from '../../store/cloudstate';
import { freshCloud } from '../../core/cloudtypes';
import { newProject } from '../../core/project';
import { readTeamHash } from '../../core/links';
import { INVITE_DAYS } from '../../core/teamtypes';
import { emptyLib } from '../../store/lib';
import { LibContext } from '../../store/LibContext';
import { init, reducer } from '../../store/reducer';
import { fakeFirestore, fetchFrom } from '../firestore';

const enter = vi.hoisted(() => vi.fn());
vi.mock('../../ui/account', async load => ({ ...(await load<typeof import('../../ui/account')>()), ACCOUNT_ON: true }));
vi.mock('../../ui/accountDialog', () => ({ openAccount: enter }));

import { TeamSheet } from '../../ui/team/TeamSheet';
import { JoinSheet } from '../../ui/team/JoinSheet';
import { Toaster } from '../../ui/common';
import { saveAccount } from '../../ui/account';
import { currentToast, dismissToast } from '../../ui/toast';
import { sample } from '../demo';

const CODE = 'abcdefghijklmnopqrstuA';
const DAY = 86_400_000;
let db = fakeFirestore();
let down = '';

const as = (uid: string) => ({ uid, token: uid });
const askAs = (uid: string) => async (m: CloudAsk): Promise<CloudReply> => {
  if (down) return { ok: false, code: down as 'offline' };
  try {
    if (m.do === 'team') return { ok: true, value: await teamWork(as(uid), m.m) };
    if (m.do === 'invite') return { ok: true, value: await lookInvite(m.lead, m.code) };
    return { ok: false, code: 'failed' };
  } catch (e) {
    return { ok: false, code: e instanceof CloudError ? e.code : 'failed' };
  }
};

const flat = (name = 'Квартира на Лесной'): Project => newProject({ ...sample(), sample: false, client: 'Петров', address: 'Минск, Лесная 12' }, name);
const shown: { list: Project[]; place: TeamPlace | null; opened: string; sync: () => Promise<void> } = { list: [], place: null, opened: '', sync: () => Promise.resolve() };
const project = (): Project => shown.list[0];

function enterAs(uid: string): void {
  saveAccount({ email: uid + '@mail.by', name: '', phone: '' });
  saveCloud(freshCloud(uid));
  setCloudView({ phase: 'ok' });
  resetTeamSync();
  closeTeamBox();
}

const worker = (uid: string, edit: TeamIo['edit']): (() => Promise<void>) => {
  const io: TeamIo = {
    ask: askAs(uid),
    list: () => shown.list,
    base: () => Object.fromEntries(shown.list.map(p => [p.id, p.updated])),
    edit,
    name: () => 'Анна',
    tell: () => undefined,
    now: Date.now
  };
  setCloudHand({ ask: io.ask, leave: () => Promise.resolve(true), flush: () => Promise.resolve('') });
  return async () => {
    hurryTeam();
    await syncTeam(uid, io);
  };
};

function Screen({ uid, start, at }: { uid: string; start: Project[]; at: TeamPlace | null }) {
  const [state, dispatch] = useReducer(reducer, { list: start, cur: start[0].id }, init);
  const [place, setPlace] = useState(at);
  useLayoutEffect(() => { Object.assign(shown, { list: state.list, place }); }, [state.list, place]);
  useLayoutEffect(() => { Object.assign(shown, { sync: worker(uid, (id, run) => act(() => dispatch({ t: 'edit', id, run }))) }); }, [uid]);
  return (
    <LibContext.Provider value={{ lib: { ...emptyLib(), brand: { ...emptyLib().brand, name: 'Каминская Анна' } }, dispatch: () => undefined }}>
      <TeamSheet open onClose={() => undefined} list={state.list} dispatch={dispatch} place={place} onPlace={setPlace} onProject={id => { Object.assign(shown, { opened: id }); }} />
      <Toaster />
    </LibContext.Provider>
  );
}

const refresh = () => act(() => shown.sync());
const show = async (uid: string, start: Project[] = [flat()], at: TeamPlace | null = null) => {
  enterAs(uid);
  const view = render(<Screen uid={uid} start={start} at={at} />);
  await refresh();
  return view;
};
const press = async (name: string | RegExp, box: { findAllByRole: typeof screen.findAllByRole } = screen) => {
  const all = await box.findAllByRole('button', { name });
  await act(async () => { fireEvent.click(all[all.length - 1]); });
};
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

const hire = async (uid: string, name: string, role: TeamRole): Promise<void> => {
  const code = CODE.slice(0, 21 - uid.length) + uid + 'A';
  await teamWork(as('anna'), { op: 'setup', name: 'Ток' });
  await teamWork(as('anna'), { op: 'invite', code, role, team: 'Ток', by: 'Анна', till: Date.now() + INVITE_DAYS * DAY });
  await teamWork(as(uid), { op: 'join', lead: 'anna', code, name, role });
};
const share = async (who: string[], part: Partial<NonNullable<Project['team']>> = {}): Promise<Project> => {
  const p = { ...flat(), team: { who, names: {}, ...part } };
  enterAs('anna');
  await syncTeam('anna', { ask: askAs('anna'), list: () => [p], base: () => ({ [p.id]: p.updated }), edit: () => undefined, name: () => 'Анна', tell: () => undefined, now: Date.now });
  return p;
};
const send = async (uid: string, id: string, role: TeamRole, marks: Record<string, { v: string; at: number }>): Promise<void> => {
  await teamWork(as(uid), { op: 'mark', lead: 'anna', id, role, data: JSON.stringify(marks), rev: '' });
};

beforeEach(async () => {
  db = fakeFirestore();
  down = '';
  enter.mockReset();
  vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'ampli-test.firebaseapp.com');
  vi.stubGlobal('fetch', fetchFrom(db));
  await dropTeams();
  dismissToast();
});
afterEach(() => {
  setCloudHand(null);
  saveCloud(null);
  saveAccount(null);
  resetCloudView();
  closeTeamBox();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('Бригада у руководителя', () => {
  it('без аккаунта предлагает войти, без подтверждённой почты просит её подтвердить', async () => {
    render(<Screen uid="anna" start={[flat()]} at={null} />);
    await press('Войти');
    await press('Создать аккаунт');
    expect(enter.mock.calls).toEqual([['in'], ['up']]);
    act(() => {
      enterAs('anna');
      setCloudView({ phase: 'unverified' });
    });
    expect(await screen.findByText(/Подтвердите почту по ссылке из письма, и бригада заработает/)).toBeTruthy();
  });

  it('создаёт бригаду, приглашение со ссылкой и отменяет его', async () => {
    await show('anna');
    type('Название бригады', '  Ток  и свет ');
    await press('Создать бригаду');
    expect(await screen.findByRole('heading', { name: 'Ток и свет' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Роль'), { target: { value: 'meas' } });
    await press('Создать приглашение');
    const text = (await screen.findByLabelText<HTMLTextAreaElement>('Текст сообщения')).value;
    expect(text).toContain('роль: замерщик');
    const at = readTeamHash(new URL(text.slice(text.lastIndexOf('\n') + 1)).hash);
    expect(at?.lead).toBe('anna');
    expect(await lookInvite('anna', at?.code ?? '')).toMatchObject({ team: 'Ток и свет', by: 'Каминская А.', role: 'meas' });
    await press('Скрыть ссылку');
    expect(screen.queryByLabelText('Текст сообщения')).toBeNull();
    await press('Отменить');
    await press('Отменить приглашение?');
    await waitFor(() => expect(screen.queryByText(/ждёт до/)).toBeNull());
    expect(await lookInvite('anna', at?.code ?? '')).toBeNull();
  });

  it('«Обновить» во время обмена не теряется, а сделанное во время обмена перечитывается', async () => {
    await show('anna');
    const flush = vi.fn(() => Promise.resolve('' as const));
    setCloudHand({ ask: askAs('anna'), leave: () => Promise.resolve(true), flush });
    type('Название бригады', 'Ток');
    await press('Создать бригаду');
    await screen.findByRole('heading', { name: 'Ток' });
    expect(flush).toHaveBeenCalledTimes(1);
    await press('Создать приглашение');
    await screen.findByLabelText('Текст сообщения');
    expect(flush).toHaveBeenCalledTimes(2);
    act(() => setCloudView({ phase: 'busy' }));
    await press('Обновить');
    expect(flush).toHaveBeenCalledTimes(3);
  });

  it('без связи не создаёт бригаду и говорит почему', async () => {
    await show('anna');
    type('Название бригады', 'Ток');
    down = 'offline';
    await press('Создать бригаду');
    expect(await screen.findByText('Нет связи с сервером. Проверьте интернет и нажмите ещё раз')).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: /Название бригады/ }).value).toBe('Ток');
  });

  it('открывает объект человеку, ставит задачу и видит её выполнение', async () => {
    await hire('petr', 'Пётр', 'work');
    await show('anna');
    fireEvent.change(await screen.findByLabelText('Дать объект бригаде'), { target: { value: project().id } });
    await press('Выбрать людей');
    expect(screen.getByRole('heading', { name: 'Квартира на Лесной' })).toBeTruthy();
    expect(screen.getByText(/Объект видите только вы/)).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: /Пётр/ }));
    await press('Добавить задачу');
    await press('Собрать щиток');
    fireEvent.change(screen.getByLabelText('Кому'), { target: { value: 'petr' } });
    type('Сделать до', '2020-01-05');
    expect(screen.getByText(/Эта дата уже прошла/)).toBeTruthy();
    await press('Добавить задачу');
    expect(await screen.findByText('Просрочена')).toBeTruthy();
    await refresh();
    expect(screen.getByText('Бригада видит щиток, задачи и отметки. Правки уходят сами.')).toBeTruthy();
    const [task] = project().team?.tasks ?? [];
    const at = Date.now();
    await send('petr', project().id, 'work', { ['task:' + task.id]: { v: 'done', at }, 'say:q1': { v: 'Где кабель?', at: at + 1 } });
    await refresh();
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: /Собрать щиток/ }).checked).toBe(true);
    expect(screen.queryByText('Просрочена')).toBeNull();
    expect(screen.getByText('Где кабель?')).toBeTruthy();
    type('Ответ', 'В кладовой');
    await press('Ответить');
    expect(screen.getByText('В кладовой')).toBeTruthy();
    expect(screen.queryByText(/^Без ответа/)).toBeNull();
  });

  it('предупреждает, что роль не видит раздел задачи, меняет и удаляет задачу', async () => {
    await hire('petr', 'Пётр', 'work');
    const p = { ...flat(), team: { who: ['petr'], names: { petr: 'Пётр' }, tasks: [{ id: 't1', text: 'Привезти кабель' }] } };
    await show('anna', [p], { id: p.id });
    await press('Изменить задачу: Привезти кабель');
    await press('Сделать замеры');
    expect(screen.getByLabelText<HTMLInputElement>('Что сделать').value).toBe('Привезти кабель');
    fireEvent.change(screen.getByLabelText('Кому'), { target: { value: 'petr' } });
    expect(screen.getByText(/роль «Монтажник» его не видит/)).toBeTruthy();
    await press('Сохранить задачу');
    expect(project().team?.tasks).toEqual([{ id: 't1', text: 'Привезти кабель', who: 'petr', kind: 'meas' }]);
    await press('Изменить задачу: Привезти кабель');
    await press('Удалить задачу');
    await press('Удалить без возврата?');
    expect(project().team?.tasks).toEqual([]);
  });

  it('меняет роль, убирает человека и закрывает объект', async () => {
    await hire('petr', 'Пётр', 'work');
    const p = await share(['petr']);
    await show('anna', [p]);
    fireEvent.change(await screen.findByLabelText('Роль: Пётр'), { target: { value: 'both' } });
    expect(await screen.findByText('Пётр: монтажник и замерщик')).toBeTruthy();
    await press(/Квартира на Лесной/);
    const note = screen.getByRole('textbox', { name: 'Заметка бригаде' });
    fireEvent.change(note, { target: { value: 'Домофон 12К' } });
    fireEvent.blur(note);
    expect(project().team?.note).toBe('Домофон 12К');
    await press('Закрыть для бригады');
    await press('Закрыть всем?');
    await refresh();
    act(() => currentToast()?.run?.());
    expect(project().team?.who).toEqual(['petr']);
    await press('Закрыть для бригады');
    await press('Закрыть всем?');
    await refresh();
    expect([...db.docs.keys()].some(k => k.includes('/objects/'))).toBe(false);
    await press('Открыть проект');
    expect(shown.opened).toBe(p.id);
    await press('К списку объектов');
    await press('Убрать');
    await press('Убрать из бригады?');
    expect(await screen.findByText('Пока только вы. Создайте приглашение и отправьте ссылку человеку.')).toBeTruthy();
    expect([...db.docs.keys()].some(k => k.includes('/members/'))).toBe(false);
  });

  it('фокус идёт за человеком: в объект на его название, обратно на строку объекта', async () => {
    await hire('petr', 'Пётр', 'work');
    await show('anna', [await share(['petr'])]);
    const row = await screen.findByRole('button', { name: /^Квартира на Лесной/ });
    row.focus();
    await act(async () => { fireEvent.click(row); });
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: /^Квартира на Лесной/ }));
    const back = screen.getByRole('button', { name: 'К списку объектов' });
    back.focus();
    await act(async () => { fireEvent.click(back); });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Квартира на Лесной/ }));
  });

  it('закрывает доступ к объекту, которого нет на устройстве', async () => {
    await hire('petr', 'Пётр', 'work');
    await share(['petr']);
    await show('anna', [flat('Другой проект')]);
    await press('Закрыть доступ');
    await refresh();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Закрыть доступ' })).toBeNull());
    expect([...db.docs.keys()].some(k => k.includes('/objects/'))).toBe(false);
  });
});

describe('Бригада у монтажника и замерщика', () => {
  it('отмечает задачу и обход, отметки ждут связи и доходят до руководителя', async () => {
    await hire('petr', 'Пётр', 'work');
    const p = await share(['petr'], { note: 'Ключи у консьержа', tasks: [{ id: 't1', text: 'Собрать щиток', who: 'petr', kind: 'build' }, { id: 't2', text: 'Сделать замеры', who: 'vera', kind: 'meas' }] });
    await show('petr');
    expect(screen.getByRole('tab', { name: 'Мне поручили' }).getAttribute('aria-selected')).toBe('true');
    await press(/Квартира на Лесной/);
    expect(screen.getByText('Ключи у консьержа')).toBeTruthy();
    expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual(['Задачи', 'Щиток', 'Обход']);
    expect(screen.getByRole('heading', { name: 'Задачи других 1' })).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: /Собрать щиток/ }));
    type('Что нужно уточнить', 'Где кабель?');
    await press('Отправить вопрос');
    expect(await screen.findByText('Ответа пока нет')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Обход' }));
    fireEvent.click((await screen.findAllByRole('checkbox', { name: /^На месте: / }))[0]);
    expect((screen.getAllByRole('checkbox', { name: /^На месте: / })[0] as HTMLInputElement).checked).toBe(true);
    await waitFor(async () => expect(Object.keys((await openTeam('petr')).objects[0].mine)).toHaveLength(3));
    act(() => setCloudView({ phase: 'offline' }));
    expect(await screen.findByText(/Нет связи\. Отметки сохранены на устройстве/)).toBeTruthy();
    act(() => setCloudView({ phase: 'ok' }));
    await refresh();
    expect(screen.getByText(/^Обновлено сегодня в/)).toBeTruthy();
    const marks = await teamWork(as('anna'), { op: 'marks', lead: 'anna', id: p.id }) as { by: string; data: string }[];
    expect(marks[0].by).toBe('petr');
    expect(Object.keys(JSON.parse(marks[0].data) as object).map(k => k.split(':')[0]).sort()).toEqual(['say', 'task', 'walk']);
  });

  it('замерщик вносит замеры и чек-лист, цен и заказчика не видит', async () => {
    await hire('vera', 'Вера', 'meas');
    const p = await share(['vera'], { tasks: [{ id: 't1', text: 'Сделать замеры', kind: 'meas' }] });
    await show('vera', [flat('Свой проект')], { id: p.id, lead: 'anna' });
    expect(document.body.textContent).not.toContain('Петров');
    await press('Открыть замеры');
    const zs = await screen.findByLabelText(/^Zs|Петля/);
    fireEvent.change(zs, { target: { value: '0,62' } });
    fireEvent.blur(zs);
    fireEvent.click(screen.getByRole('tab', { name: 'Чек-лист' }));
    fireEvent.click((await screen.findAllByRole('checkbox'))[0]);
    expect(screen.getByText('Осталось 8')).toBeTruthy();
    await waitFor(async () => expect(Object.keys((await openTeam('vera')).objects[0].mine).map(k => k.split(':')[0]).sort()).toEqual(['check', 'meas']));
    await press('К списку объектов');
    expect(await screen.findByText('Не отправлено отметок: 2')).toBeTruthy();
  });

  it('выходит из бригады, объекты исчезают с устройства', async () => {
    await hire('petr', 'Пётр', 'work');
    await share(['petr']);
    await show('petr');
    await press('Выйти из бригады');
    await press('Выйти и закрыть объекты?');
    expect(await screen.findByText('Вы вышли из бригады «Ток»')).toBeTruthy();
    expect((await openTeam('petr')).objects).toEqual([]);
    expect(screen.queryByRole('tab', { name: 'Мне поручили' })).toBeNull();
  });

  it('объект из более новой версии просит обновить страницу', async () => {
    await hire('petr', 'Пётр', 'work');
    const p = await share(['petr']);
    const doc = [...db.docs.entries()].find(([k]) => k.endsWith('/objects/' + p.id));
    if (doc) doc[1].fields.data = { stringValue: JSON.stringify({ schema: 999 }) };
    await show('petr', [flat()], { id: p.id, lead: 'anna' });
    expect(await screen.findByRole('button', { name: 'Обновить страницу' })).toBeTruthy();
  });
});

describe('Приглашение в бригаду', () => {
  const at = { lead: 'anna', code: CODE };
  const joined = vi.fn();
  const invited = async (till = Date.now() + DAY) => {
    await teamWork(as('anna'), { op: 'setup', name: 'Ток' });
    await teamWork(as('anna'), { op: 'invite', code: CODE, role: 'work', team: 'Ток', by: 'Анна', till });
  };
  const page = (uid: string) => {
    setCloudHand({ ask: askAs(uid), leave: () => Promise.resolve(true), flush: () => Promise.resolve('') });
    return render(
      <LibContext.Provider value={{ lib: emptyLib(), dispatch: () => undefined }}>
        <JoinSheet at={at} onClose={() => undefined} onJoined={joined} />
        <Toaster />
      </LibContext.Provider>
    );
  };
  beforeEach(() => joined.mockReset());

  it('до входа показывает бригаду и роль, после входа принимает имя', async () => {
    await invited();
    page('petr');
    expect(await screen.findByRole('dialog', { name: 'Приглашение в бригаду «Ток»' })).toBeTruthy();
    expect(within(screen.getByRole('dialog')).getByText('Монтажник')).toBeTruthy();
    await press('Войти');
    expect(enter).toHaveBeenCalledWith('in');
    act(() => enterAs('petr'));
    await press('Вступить');
    expect(screen.getByText('Впишите имя: по нему вас узнает руководитель')).toBeTruthy();
    expect(joined).not.toHaveBeenCalled();
    type('Ваше имя для бригады', 'Пётр Сидоров');
    await press('Вступить');
    await waitFor(() => expect(joined).toHaveBeenCalledOnce());
    expect([...db.docs.values()].find(d => d.name.endsWith('/members/petr'))?.fields.name.stringValue).toBe('Пётр Сидоров');
  });

  it('объясняет, почему вступить нельзя', async () => {
    enterAs('petr');
    const used = page('petr');
    expect(await screen.findByText(/уже использовано или отменено/)).toBeTruthy();
    used.unmount();
    await invited(Date.now() - 1000);
    const late = page('petr');
    expect(await screen.findByText(/Срок приглашения вышел/)).toBeTruthy();
    late.unmount();
    await teamWork(as('anna'), { op: 'uninvite', code: CODE });
    await invited();
    enterAs('anna');
    page('anna');
    await screen.findByLabelText('Ваше имя для бригады');
    type('Ваше имя для бригады', 'Анна');
    await press('Вступить');
    expect(await screen.findByText(/Это приглашение в вашу бригаду/)).toBeTruthy();
    expect(joined).not.toHaveBeenCalled();
  });

  it('без связи даёт попробовать ещё раз', async () => {
    await invited();
    enterAs('petr');
    down = 'offline';
    page('petr');
    expect(await screen.findByText(/Нет связи с сервером/)).toBeTruthy();
    down = '';
    await press('Попробовать ещё раз');
    await screen.findByLabelText('Ваше имя для бригады');
    type('Ваше имя для бригады', 'Пётр');
    down = 'busy';
    await press('Вступить');
    expect(await screen.findByText('Сервер занят. Нажмите ещё раз через минуту')).toBeTruthy();
    expect(joined).not.toHaveBeenCalled();
  });
});
