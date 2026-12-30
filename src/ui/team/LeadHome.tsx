import { useId, useMemo, useState } from 'react';
import type { Project } from '../../core/types';
import type { TeamPerson } from '../../core/teamtypes';
import type { TeamRole } from '../../core/team';
import type { TeamBox } from '../../store/teambox';
import { ROLES, crewStats, roleName } from '../../core/teamwork';
import type { CrewStats } from '../../core/teamwork';
import { isArchived } from '../../core/projlist';
import { localDay } from '../../core/acts';
import { plural } from '../../core/format';
import { closeForCrew, removePerson, setRole } from '../../cloud/team';
import { useLib } from '../../store/LibContext';
import { ArmButton, Err, errAttrs } from '../common';
import { Empty } from '../fields';
import { Button, Field, Kpi, KpiStrip } from '../kit';
import { IconChev } from '../Icons';
import { useNow } from '../now';
import { toastBad, toastOk } from '../toast';
import { InviteBox } from './InviteBox';
import { TeamName } from './TeamName';
import { TEAM_FAIL } from './words';

const share = (label: string, x: { done: number; total: number }): string => (x.total ? label + ' ' + x.done + '/' + x.total : '');

function Person({ x }: { x: TeamPerson }) {
  const [busy, setBusy] = useState(false);
  const change = async (role: TeamRole) => {
    setBusy(true);
    const r = await setRole(x.uid, role);
    setBusy(false);
    if (r.ok) toastOk(x.name + ': ' + roleName(role).toLowerCase());
    else toastBad(TEAM_FAIL[r.code]);
  };
  const remove = async () => {
    setBusy(true);
    const r = await removePerson(x.uid);
    setBusy(false);
    if (r.ok) toastOk(x.name + ' больше не видит ваши объекты');
    else toastBad(TEAM_FAIL[r.code]);
  };
  return (
    <li className="tm-man">
      <b>{x.name}</b>
      <select aria-label={'Роль: ' + x.name} value={x.role} disabled={busy} onChange={e => void change(e.target.value as TeamRole)}>{ROLES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
      <ArmButton size="sm" disabled={busy} label="Убрать" armedLabel="Убрать из бригады?" onRun={() => void remove()} />
    </li>
  );
}

export function LeadHome({ box, uid, list, onObject }: { box: TeamBox; uid: string; list: readonly Project[]; onObject: (id: string) => void }) {
  const id = useId();
  const { lib } = useLib();
  const now = useNow();
  const today = localDay(now);
  const [pick, setPick] = useState('');
  const [asked, setAsked] = useState(false);
  const lack = asked && !pick ? { msg: 'Выберите проект', hard: true } : null;
  const [naming, setNaming] = useState(false);
  const { lead } = box;
  const rows = useMemo(() => list.filter(p => p.team?.who.length && !p.archived).map((p): { p: Project; s: CrewStats } => ({ p, s: crewStats(p, today) })), [list, today]);
  if (!lead) {
    return (
      <div className="tm-start">
        <h3>Работайте над объектом вместе</h3>
        <ul>
          <li>Монтажник видит на телефоне щиток, порядок сборки и точки обхода.</li>
          <li>Замерщик вносит замеры, и они сразу попадают в ваш протокол.</li>
          <li>Вы ставите задачи и видите, кто и что отметил.</li>
        </ul>
        <p>Цены, смета, контакты заказчика и подписи бригаде не передаются.</p>
        <TeamName fresh name={lib.brand.company.trim()} />
      </div>
    );
  }
  const { people } = lead;
  const free = list.filter(p => !p.sample && !isArchived(p) && !p.team?.who.length);
  const lost = lead.objects.filter(o => !list.some(p => p.id === o.id) && !box.close.includes(o.id));
  const open = rows.reduce((n, x) => n + x.s.tasks.total - x.s.tasks.done, 0);
  const late = rows.reduce((n, x) => n + x.s.tasks.late, 0);
  const asks = rows.reduce((n, x) => n + x.s.says, 0);
  const byRole = ROLES.map(([k, t]) => [t.toLowerCase(), people.filter(x => x.role === k).length] as const).filter(([, n]) => n).map(([t, n]) => t + ' ' + n).join(', ');
  return (
    <div className="ks-page">
      <KpiStrip label="Итог бригады">
        <Kpi label="В бригаде" value={people.length} unit={plural(people.length, ['человек', 'человека', 'человек'])} sub={byRole || 'Отправьте первое приглашение'} />
        <Kpi label="Общие объекты" value={rows.length} unit={plural(rows.length, ['объект', 'объекта', 'объектов'])} sub={rows.length ? 'открыты бригаде' : 'Пока ничего не открыто'} />
        <Kpi label="Задачи в работе" value={open} tone={late ? 'warn' : undefined} sub={late ? 'просрочено ' + late : open ? 'все в срок' : 'Открытых задач нет'} />
        <Kpi label="Вопросы без ответа" value={asks} tone={asks ? 'warn' : undefined} sub={asks ? 'откройте объект и ответьте' : 'Новых вопросов нет'} />
      </KpiStrip>
      <div className="tm-cols">
        <div className="tm-main">
          <section className="box wk-sec" aria-labelledby={id + 'o'}>
            <div className="wk-sec-h"><h3 id={id + 'o'}>Объекты бригады</h3></div>
            {rows.length > 0 ? (
              <ul className="tm-objs">
                {rows.map(({ p, s }) => (
                  <li key={p.id}>
                    <button type="button" className="tm-obj" data-obj={p.id} onClick={() => onObject(p.id)}>
                      <span className="tm-obj-t"><b>{p.name || 'Без названия'}</b><small>{p.address || people.filter(x => p.team?.who.includes(x.uid)).map(x => x.name).join(', ')}</small></span>
                      <span className="tm-obj-s">{[share('Задачи', s.tasks), share('Обход', s.walk), share('Замеры', s.meas), share('Чек-лист', s.check)].filter(Boolean).map(t => <span key={t}>{t}</span>)}</span>
                      {(s.says > 0 || s.tasks.late > 0) && <span className="tm-obj-w">{[s.says ? 'Вопросов: ' + s.says : '', s.tasks.late ? 'Просрочено: ' + s.tasks.late : ''].filter(Boolean).join(', ')}</span>}
                      <IconChev />
                    </button>
                  </li>
                ))}
              </ul>
            ) : <Empty>{people.length ? 'Выберите проект ниже и отметьте, кто на нём работает.' : 'Сначала пригласите человека, затем откройте ему объект.'}</Empty>}
            {people.length > 0 && (free.length > 0 ? (
              <form className="tm-give" onSubmit={e => { e.preventDefault(); setAsked(true); if (pick) onObject(pick); else e.currentTarget.querySelector<HTMLElement>('input,select')?.focus(); }}>
                <Field id={id + 'p'} label="Дать объект бригаде">
                  <select id={id + 'p'} value={pick} {...errAttrs(lack, id + 'pe')} onChange={e => setPick(e.target.value)}>
                    <option value="">Выберите проект</option>
                    {free.map(p => <option key={p.id} value={p.id}>{p.name || 'Без названия'}</option>)}
                  </select>
                </Field>
                <Button type="submit" variant={rows.length ? 'default' : 'primary'}>Выбрать людей</Button>
                <Err e={lack} id={id + 'pe'} />
              </form>
            ) : !rows.length && <p className="tm-pad tm-p muted">Своих проектов пока нет. Создайте проект, и его можно будет открыть бригаде.</p>)}
            {lost.length > 0 && (
              <div className="tm-lost">
                <p>Бригаде открыто объектов, которых нет на этом устройстве: {lost.length}. Если проекты удалены, закройте доступ.</p>
                <Button size="sm" onClick={() => { for (const o of lost) void closeForCrew(o.id); }}>Закрыть доступ</Button>
              </div>
            )}
          </section>
        </div>
        <div className="tm-side">
          <section className="box wk-sec" aria-labelledby={id + 'm'}>
            <div className="wk-sec-h"><h3 id={id + 'm'}>{lead.name}</h3><Button size="sm" variant="quiet" aria-expanded={naming} onClick={() => setNaming(!naming)}>{naming ? 'Отмена' : 'Переименовать'}</Button></div>
            {naming && <div className="tm-pad"><TeamName name={lead.name} onDone={() => setNaming(false)} /></div>}
            {people.length > 0 ? <ul className="tm-men">{people.map(x => <Person key={x.uid} x={x} />)}</ul> : <p className="tm-pad tm-p muted">Пока только вы. Создайте приглашение и отправьте ссылку человеку.</p>}
          </section>
          <InviteBox lead={lead} uid={uid} />
        </div>
      </div>
    </div>
  );
}
