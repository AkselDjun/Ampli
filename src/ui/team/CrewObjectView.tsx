import { useEffect } from 'react';
import type { CrewObject, CrewTeam, TeamBox } from '../../store/teambox';
import type { CrewTab } from '../../core/teamwork';
import { crewTabs } from '../../core/teamwork';
import { TabPanel } from '../common';
import { Button } from '../kit';
import { Empty } from '../fields';
import { CrewSite } from './CrewSite';
import { CrewTasks } from './CrewTasks';
import { TeamHead } from './TeamHead';
import { useCrewObject } from './useCrewObject';

export function CrewObjectView({ box, o, crew, uid, open, tab, onTab, onName, onHome }: { box: TeamBox; o: CrewObject; crew: CrewTeam; uid: string; open: boolean; tab: CrewTab; onTab: (t: CrewTab) => void; onName: (name: string) => void; onHome: () => void }) {
  const { p, waiting, dispatch, mark } = useCrewObject(o, uid, crew.role);
  const name = p?.name || 'Объект';
  useEffect(() => onName(name), [name, onName]);
  if (!p) {
    return (
      <>
        <TeamHead box={box} name={name} onHome={onHome} />
        <Empty action={<Button variant="primary" onClick={() => window.location.reload()}>Обновить страницу</Button>}>Руководитель работает в новой версии Ampli. Обновите страницу, чтобы открыть объект.</Empty>
      </>
    );
  }
  return (
    <>
      <TeamHead box={box} name={name} address={p.address} unsent={waiting} onHome={onHome} />
      {o.newer && <p className="tm-warn" role="status">Руководитель обновил Ampli, новые правки объекта здесь не видны. Обновите страницу.</p>}
      {crewTabs(crew.role).map(t => (
        <TabPanel key={t} scope="tm" id={t} cur={tab} lazy>
          {t === 'tasks' ? <CrewTasks p={p} uid={uid} role={crew.role} mark={mark} onTab={onTab} /> : <CrewSite p={p} tab={t} open={open} dispatch={dispatch} />}
        </TabPanel>
      ))}
    </>
  );
}
