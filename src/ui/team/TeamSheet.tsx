import type { Dispatch, ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { Project } from '../../core/types';
import type { CrewTab } from '../../core/teamwork';
import type { Action } from '../../store/reducer';
import type { TeamPlace } from '../CloudSync';
import type { TeamRole, TeamShare } from '../../core/team';
import { crewTabs } from '../../core/teamwork';
import { pullTeam } from '../../cloud/team';
import { useCloudUid, useCloudView } from '../../store/cloudstate';
import type { TeamBox } from '../../store/teambox';
import { freshTeam, lookAt, openTeam, useTeamBox } from '../../store/teambox';
import { useAccount } from '../account';
import { openAccount } from '../accountDialog';
import { useBackClose } from '../back';
import { Sheet, TabPanel, Tabs } from '../common';
import type { TabDef } from '../common';
import { Empty } from '../fields';
import { Button, IconButton } from '../kit';
import { IconBack } from '../Icons';
import { toastBad } from '../toast';
import { CrewHome } from './CrewHome';
import { CrewObjectView } from './CrewObjectView';
import { LeadHome } from './LeadHome';
import { LeadObject } from './LeadObject';
import { TeamHead } from './TeamHead';
import { TeamState } from './TeamState';
import '../../styles/report.css';
import '../../styles/kpis.css';
import '../../styles/team.css';

const DEMO_ROLES: TeamRole[] = ['work', 'meas'];

const demoBox = (team: TeamShare): TeamBox => ({
  ...freshTeam('demo'),
  lead: { name: 'Учебная бригада', people: team.who.map((uid, i) => ({ uid, name: team.names[uid] ?? 'Участник', role: DEMO_ROLES[i % 2] })), invites: [], objects: [] },
  objects: []
});

export const TEAM_POLL_MS = 60_000;

const TAB_LABEL: Record<CrewTab, string> = { tasks: 'Задачи', panel: 'Щиток', walk: 'Обход', meas: 'Замеры', check: 'Чек-лист' };

export function TeamSheet({ open, onClose, list, dispatch, place, onPlace, onProject }: {
  open: boolean;
  onClose: () => void;
  list: readonly Project[];
  dispatch: Dispatch<Action>;
  place: TeamPlace | null;
  onPlace: (at: TeamPlace | null) => void;
  onProject: (id: string) => void;
}) {
  const account = useAccount();
  const uid = useCloudUid();
  const box = useTeamBox();
  const { phase } = useCloudView();
  const [name, setName] = useState('');
  const [tabOf, setTabOf] = useState<{ id: string; tab: CrewTab }>({ id: '', tab: 'tasks' });

  useEffect(() => {
    if (!open || !uid) return undefined;
    void openTeam(uid).catch(() => toastBad('Не удалось открыть данные бригады на этом устройстве. Обновите страницу'));
    pullTeam();
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') pullTeam(); }, TEAM_POLL_MS);
    return () => window.clearInterval(t);
  }, [open, uid]);

  const crews = box?.crews ?? [];
  const side = place ? (place.lead === undefined ? 'lead' : 'crew') : (box && !box.lead && crews.length ? 'crew' : 'lead');
  const own = side === 'lead' && place?.id ? list.find(p => p.id === place.id) : undefined;
  const got = side === 'crew' && place?.id ? box?.objects.find(o => o.id === place.id && o.lead === place.lead) : undefined;
  const crew = got && crews.find(c => c.lead === got.lead);
  const deep = !!own || !!crew;
  const eye = open && deep ? place?.id ?? '' : '';
  useEffect(() => {
    lookAt(eye);
    return () => lookAt('');
  }, [eye]);
  const page = useRef<HTMLDivElement>(null);
  const left = useRef(eye);
  useEffect(() => {
    const was = left.current;
    left.current = eye;
    if (was === eye || !page.current || (document.activeElement && document.activeElement !== document.body)) return;
    const row = [...page.current.querySelectorAll<HTMLElement>('.tm-obj')].find(x => x.dataset.obj === was);
    (eye ? page.current.querySelector<HTMLElement>('.tm-head h3') : row)?.focus();
  }, [eye]);
  const home = () => onPlace({ id: '', ...(side === 'crew' ? { lead: place?.lead ?? '' } : {}) });
  useBackClose(open && deep, home);

  const tabs: TabDef[] = crew ? crewTabs(crew.role).map(t => ({ id: t, label: TAB_LABEL[t] })) : !deep && crews.length ? [{ id: 'lead', label: 'Моя бригада' }, { id: 'crew', label: 'Мне поручили' }] : [];
  const tab: CrewTab = got && crew && tabOf.id === got.id && crewTabs(crew.role).includes(tabOf.tab) ? tabOf.tab : 'tasks';
  const goTab = (t: CrewTab) => setTabOf({ id: got?.id ?? '', tab: t });
  const onTab = (t: string) => (crew ? goTab(t as CrewTab) : onPlace({ id: '', ...(t === 'crew' ? { lead: '' } : {}) }));

  const body = (): ReactNode => {
    if (own?.demo && own.team) {
      const crewBox = demoBox(own.team);
      return (
        <>
          <div className="tm-head">
            <IconButton label="К списку объектов" tip="К списку объектов" onClick={home}><IconBack /></IconButton>
            <div className="tm-head-t"><h3 tabIndex={-1}>{own.name}</h3><p>{own.address}</p></div>
          </div>
          <p className="muted">Это пример: люди придуманы, бригаде ничего не отправляется. В своём проекте отметки приходят с телефонов монтажника и замерщика.</p>
          <LeadObject key={own.id} box={crewBox} p={own} dispatch={dispatch} onOpen={() => onProject(own.id)} onHome={home} />
        </>
      );
    }
    if (!account) {
      const shown = list.find(p => p.demo && p.team);
      return (
        <Empty action={<><Button variant="primary" onClick={() => openAccount('up')}>Создать аккаунт</Button><Button onClick={() => openAccount('in')}>Войти</Button>{shown && <Button onClick={() => onPlace({ id: shown.id })}>Посмотреть на примере</Button>}</>}>
          Бригада работает через аккаунт: так объект, задачи и отметки видны на телефонах всех, кого вы пригласили.
        </Empty>
      );
    }
    if (phase === 'unverified') return <Empty action={<Button variant="primary" onClick={() => openAccount('in')}>Открыть аккаунт</Button>}>Подтвердите почту по ссылке из письма, и бригада заработает.</Empty>;
    if (!box?.at) return box && phase !== 'off' && phase !== 'busy' && phase !== 'wait' && phase !== 'ok' ? <TeamState box={box} /> : <p className="tm-p muted" role="status">Загружаем бригаду…</p>;
    if (got && crew) return <CrewObjectView key={got.lead + got.id} box={box} o={got} crew={crew} uid={uid} open={open} tab={tab} onTab={goTab} onName={setName} onHome={home} />;
    if (own) return <><TeamHead box={box} name={own.name || 'Без названия'} address={own.address} onHome={home} /><LeadObject key={own.id} box={box} p={own} dispatch={dispatch} onOpen={() => onProject(own.id)} onHome={home} /></>;
    const homes = side === 'crew' ? <CrewHome box={box} uid={uid} onObject={(lead, id) => onPlace({ lead, id })} /> : <LeadHome box={box} uid={uid} list={list} onObject={id => onPlace({ id })} />;
    return (
      <>
        <TeamState box={box} />
        {tabs.length ? <TabPanel scope="tm" id={side} cur={side}>{homes}</TabPanel> : homes}
      </>
    );
  };
  const sub = crew ? name : own ? own.name || 'Без названия' : side === 'lead' ? box?.lead?.name : undefined;
  return (
    <Sheet open={open} onClose={onClose} title="Бригада" kind="page" name="team" sub={sub} bar={tabs.length ? <Tabs scope="tm" label={crew ? 'Разделы объекта' : 'Бригады'} cur={crew ? tab : side} onChange={onTab} items={tabs} /> : undefined} tip="Руководитель открывает людям объекты и ставит задачи. Монтажник видит щиток и обход, замерщик вносит замеры и чек-лист. Цены, смета, контакты заказчика и подписи бригаде не передаются. Отметки сохраняются на устройстве и без интернета, а уходят, когда он появится.">
      <div className="tm" ref={page}>{body()}</div>
    </Sheet>
  );
}
