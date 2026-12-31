import { useMemo, useState } from 'react';
import type { Calc, Project } from '../../core/types';
import type { CrewTab } from '../../core/teamwork';
import type { Action } from '../../store/reducer';
import { calcAll } from '../../core/calc';
import { panelView } from '../../core/boards';
import { progress } from '../../core/checklist';
import { BuildStepsView } from '../BuildSteps';
import { CheckSections } from '../CheckSections';
import { Empty } from '../fields';
import { Kpi, KpiStrip, Meter } from '../kit';
import { MeasBoard } from '../MeasBoard';
import { PanelPick } from '../PanelPick';
import { ProtoFields } from '../ProtoFields';
import { WalkTab } from '../WalkTab';
import { useWakeLock } from '../wakeLock';
import '../../styles/panelsheet.css';

const useCalc = (p: Project): Calc => {
  const { lines, cfg, weak, floor } = p;
  return useMemo(() => calcAll(lines, cfg, { weak, floor }), [lines, cfg, weak, floor]);
};

function Panel({ p, tab, open, dispatch }: { p: Project; tab: 'panel' | 'meas'; open: boolean; dispatch: (x: Action) => void }) {
  const whole = useCalc(p);
  const [pick, setPick] = useState('');
  const [proto, setProto] = useState(false);
  const board = p.lines.some(l => l.feed && l.id === pick) ? pick : '';
  const { a } = panelView(p, whole, board);
  const empty = !a.rows.some(x => x.r.In);
  return (
    <>
      <PanelPick lines={p.lines} a={whole} cur={board} onPick={setPick} />
      {empty ? <Empty>В этом щитке пока нет групп с приборами. Руководитель добавит их в проект.</Empty>
        : tab === 'panel' ? <BuildStepsView key={'b' + board} a={a} />
          : <MeasBoard key={'m' + board} open={open} a={a} dispatch={dispatch}><ProtoFields p={p} dispatch={dispatch} open={proto} onOpen={setProto} /></MeasBoard>}
    </>
  );
}

export function CrewSite({ p, tab, open, dispatch }: { p: Project; tab: Exclude<CrewTab, 'tasks'>; open: boolean; dispatch: (x: Action) => void }) {
  useWakeLock(open && tab !== 'check');
  if (tab === 'walk') return <WalkTab p={p} dispatch={dispatch} />;
  if (tab === 'panel' || tab === 'meas') return <Panel key={tab} p={p} tab={tab} open={open} dispatch={dispatch} />;
  const pr = progress(p.checks, p.cfg.supply === 3);
  return (
    <div className="ks-page">
      <KpiStrip label="Итог чек-листа" className="ks-fit">
        <Kpi label="Чек-лист приёмки" value={pr.done} unit={'из ' + pr.total} tone={pr.done === pr.total ? 'ok' : undefined} sub={pr.done === pr.total ? 'Всё отмечено' : 'Осталось ' + (pr.total - pr.done)} meter={<Meter done={pr.done} total={pr.total} label={'Отмечено ' + pr.done + ' из ' + pr.total} />} />
      </KpiStrip>
      <CheckSections three={p.cfg.supply === 3} scope="tm-c" checks={p.checks ?? {}} onCheck={(id, on) => dispatch({ t: 'check', id, on })} />
    </div>
  );
}
