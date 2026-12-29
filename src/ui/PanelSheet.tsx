import { useEffect, useState } from 'react';
import { panelView } from '../core/boards';
import { PanelPick } from './PanelPick';
import type { Calc, Line, Project } from '../core/types';
import type { Action } from '../store/reducer';
import { protocolRows } from '../core/protocol';
import { Sheet, TabPanel, Tabs } from './common';
import { Button } from './kit';
import { useWakeLock } from './wakeLock';
import { Empty } from './fields';
import { PanelViews } from './PanelViews';
import { backLines, moveCheck, movePlan } from '../core/panelcard';
import { balanceLines } from '../core/calc';
import { toastBack, toastOk } from './toast';
import { BuildStepsView } from './BuildSteps';
import { MeasBoard } from './MeasBoard';
import { ProtoFields } from './ProtoFields';
import type { PrintMode } from './WorkSheet';
import '../styles/report.css';
import '../styles/panelsheet.css';

export interface MeasFocus {
  id: 'pDate' | 'pDev';
  n: number;
}

export function PanelSheet({
  open, onClose, p, a: whole, board = '', onBoard = () => undefined, dispatch, onPrint, tab: tabIn, onTab, sel, hot, onHot, onPick, onOpenGroup, onAdd, onRooms, focus
}: {
  open: boolean;
  onClose: () => void;
  p: Project;
  a: Calc;
  board?: string;
  onBoard?: (id: string) => void;
  dispatch: (x: Action) => void;
  onPrint: (m: PrintMode) => void;
  tab?: string;
  onTab?: (tab: string) => void;
  sel: string | null;
  hot: string | null;
  onHot: (id: string | null) => void;
  onPick: (id: string) => void;
  onOpenGroup: (id: string) => void;
  onAdd: () => void;
  onRooms: () => void;
  focus?: MeasFocus;
}) {
  const [ownTab, setOwnTab] = useState(tabIn ?? 'board');
  const tab = tabIn ?? ownTab;
  const setTab = (t: string) => {
    setOwnTab(t);
    onTab?.(t);
  };
  const [protoOpen, setProtoOpen] = useState(false);
  const [seen, setSeen] = useState<MeasFocus | undefined>(undefined);
  if (open && focus && focus !== seen) {
    setSeen(focus);
    setProtoOpen(true);
  }
  useEffect(() => {
    if (!open || !focus) return;
    const t = window.setTimeout(() => document.getElementById(focus.id)?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [open, focus]);
  const a = panelView(p, whole, board).a;
  const change = (text: string, run: (lines: Line[]) => Line[]) => {
    const was = p.lines;
    const after = run(was);
    dispatch({ t: 'mapLines', project: p.id, run });
    toastBack(text, () => {
      dispatch({ t: 'mapLines', project: p.id, run: now => backLines(now, was, after) });
      toastOk('Щиток возвращён');
    });
  };
  const move = (id: string, to: string, zone?: string) => change(zone === undefined ? 'Порядок групп изменён' : zone ? 'Группа перенесена в помещение «' + zone + '»' : 'Группа перенесена в «Без помещения»', ls => movePlan(ls, id, to, zone));
  const rows = protocolRows(whole);
  const done = rows.filter(r => r.verdict !== 'none').length;
  const empty = !a.rows.some(x => x.r.In);
  const bar = tab === 'steps' ? 'assembly' : tab;
  useWakeLock(open && !empty && (bar === 'assembly' || bar === 'meas'));
  return (
    <Sheet open={open} onClose={onClose} title="Щиток" tourId="panel" kind="page" name="panel" sub={p.name || 'Без названия'} footer={bar === 'assembly' ? (
      <>
        <span className="foot-st">{empty ? 'Добавьте группу с приборами, чтобы напечатать сборку' : 'Лист сборки целиком или каждый шаг на своём листе'}</span>
        <Button disabled={empty} onClick={() => onPrint('steps')}>Печать шагов</Button>
        <Button variant="primary" disabled={empty} onClick={() => onPrint('assembly')}>Печать листа</Button>
      </>
    ) : undefined} bar={<Tabs scope="pnl" label="Разделы щитка" cur={bar} onChange={setTab} items={[{ id: 'board', label: 'Состав' }, { id: 'assembly', label: 'Сборка' }, { id: 'meas', label: rows.length ? 'Замеры ' + done + '/' + rows.length : 'Замеры' }]} />} tip="«Состав» показывает щиток по рядам: нажмите на аппарат, чтобы увидеть его группы. В «Сборке» слева порядок сборки: «Весь щиток» показывает монтажную схему и таблицы, шаги ведут от корпуса до кабеля каждой группы. В «Замерах» нажмите на автомат и введите результаты: зелёный рычажок соответствует, красный нет, серый ещё не измерено. Пока открыты «Сборка» или «Замеры», экран не гаснет.">
      <PanelPick lines={p.lines} a={whole} cur={board} onPick={onBoard} />
      <TabPanel scope="pnl" id="board" cur={bar}>
        {empty ? (
          <Empty className="rep-empty" action={<><Button variant="primary" onClick={onAdd}>Добавить группу</Button>{!board && <Button onClick={onRooms}>Собрать по комнатам</Button>}</>}>{board ? 'Подщиток соберётся, когда в нём появится группа с приборами.' : 'Щиток соберётся, когда в проекте появится группа с приборами.'}</Empty>
        ) : <div className="pnl-board">
          <PanelViews key={'pv-' + board} a={a} sel={sel} hot={hot} onHot={onHot} onPick={onPick} onOpen={onOpenGroup} onMove={move} check={(id, to, zone) => moveCheck(p, a, board, id, to, zone)} onFeed={() => board && onOpenGroup(board)} onBalance={() => change('Фазы выровнены', ls => balanceLines(ls, p.cfg))} />
        </div>}
      </TabPanel>
      <TabPanel scope="pnl" id="assembly" cur={bar} lazy>
        {empty
          ? <Empty className="rep-empty">Добавьте группу с приборами, и здесь появится сборка щитка: монтажная схема и шаги от корпуса и аппаратов до кабеля каждой группы.</Empty>
          : <BuildStepsView key={(tab === 'steps' ? 'steps' : 'all') + board} a={a} start={tab === 'steps' ? 0 : -1} />}
      </TabPanel>
      <TabPanel scope="pnl" id="meas" cur={bar}>
        <MeasBoard key={'mb-' + board} open={open && bar === 'meas'} a={a} dispatch={dispatch}>
          <ProtoFields p={p} dispatch={dispatch} open={protoOpen} onOpen={setProtoOpen} />
        </MeasBoard>
      </TabPanel>
    </Sheet>
  );
}
