import { useId, useMemo } from 'react';
import type { CrewObject, CrewTeam, TeamBox } from '../../store/teambox';
import { roleName, tasksOf } from '../../core/teamwork';
import { localDay } from '../../core/acts';
import { crewView } from '../../store/teammarks';
import { readCopy } from '../../cloud/teamsync';
import { leaveTeam } from '../../cloud/team';
import { ArmButton } from '../common';
import { Empty } from '../fields';
import { IconChev } from '../Icons';
import { useNow } from '../now';
import { toastBad, toastOk } from '../toast';
import { TEAM_FAIL } from './words';

function Row({ o, uid, today, onOpen }: { o: CrewObject; uid: string; today: string; onOpen: () => void }) {
  const { data, marks, mine } = o;
  const p = useMemo(() => {
    const copy = readCopy(data);
    return copy && crewView(copy, { marks, mine }, uid);
  }, [data, marks, mine, uid]);
  const tasks = p ? tasksOf(p, today).filter(t => !t.done && (!t.who || t.who === uid)) : [];
  const late = tasks.filter(t => t.late).length;
  const wait = Object.keys(mine).length;
  return (
    <li>
      <button type="button" className="tm-obj" data-obj={o.id} onClick={onOpen}>
        <span className="tm-obj-t"><b>{p?.name || 'Объект'}</b><small>{p ? p.address || 'Адрес не указан' : 'Обновите страницу, чтобы открыть'}</small></span>
        <span className="tm-obj-s">{tasks.length ? <span>Ваших задач: {tasks.length}</span> : <span>Открытых задач нет</span>}{wait > 0 && <span>Не отправлено отметок: {wait}</span>}</span>
        {late > 0 && <span className="tm-obj-w">Просрочено: {late}</span>}
        <IconChev />
      </button>
    </li>
  );
}

function Crew({ c, box, uid, today, onObject }: { c: CrewTeam; box: TeamBox; uid: string; today: string; onObject: (lead: string, id: string) => void }) {
  const id = useId();
  const list = box.objects.filter(o => o.lead === c.lead);
  const wait = list.reduce((n, o) => n + Object.keys(o.mine).length, 0);
  const leave = async () => {
    const r = await leaveTeam(c.lead);
    if (r.ok) toastOk('Вы вышли из бригады «' + c.name + '»');
    else toastBad(TEAM_FAIL[r.code]);
  };
  return (
    <section className="box wk-sec" aria-labelledby={id}>
      <div className="wk-sec-h"><h3 id={id}>{c.name}</h3><span className="tm-role">{roleName(c.role)}</span></div>
      {list.length > 0
        ? <ul className="tm-objs">{list.map(o => <Row key={o.id} o={o} uid={uid} today={today} onOpen={() => onObject(c.lead, o.id)} />)}</ul>
        : <Empty>Руководитель пока не открыл вам объекты. Когда откроет, они появятся здесь.</Empty>}
      <div className="tm-pad tm-leave">
        <span className="muted">Вас видят как «{c.me}»</span>
        <ArmButton size="sm" variant="quiet" label="Выйти из бригады" armedLabel={wait ? 'Выйти без отправки отметок?' : 'Выйти и закрыть объекты?'} onRun={() => void leave()} />
      </div>
    </section>
  );
}

export function CrewHome({ box, uid, onObject }: { box: TeamBox; uid: string; onObject: (lead: string, id: string) => void }) {
  const today = localDay(useNow());
  if (!box.crews.length) return <Empty>Вы пока не состоите в чужих бригадах. Откройте ссылку-приглашение, которую прислал руководитель.</Empty>;
  return <div className="ks-page tm-crews">{box.crews.map(c => <Crew key={c.lead} c={c} box={box} uid={uid} today={today} onObject={onObject} />)}</div>;
}
