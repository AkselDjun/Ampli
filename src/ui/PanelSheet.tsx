import { useEffect, useState } from 'react';
import { panelView } from '../core/boards';
import { PanelPick } from './PanelPick';
import type { Calc, Project } from '../core/types';
import type { Action } from '../store/reducer';
import { ymd } from '../core/format';
import { protocolRows } from '../core/protocol';
import { toolLabel } from '../core/profile';
import { useLib } from '../store/LibContext';
import { Err, Sheet, TabPanel, Tabs, errAttrs } from './common';
import { DATE_MIN, protoDateErr } from '../core/limits';
import { localDay } from '../core/acts';
import { useNow } from './now';
import { Button, Field } from './kit';
import { useWakeLock } from './wakeLock';
import { Empty } from './fields';
import { PanelPane } from './Side';
import { PanelDash } from './PanelDash';
import { BuildStepsView } from './BuildSteps';
import { MeasBoard } from './MeasBoard';
import type { PrintMode } from './WorkSheet';
import '../styles/report.css';
import '../styles/panelsheet.css';

export interface MeasFocus {
  id: 'pDate' | 'pDev';
  n: number;
}

export function PanelSheet({
  open, onClose, p, a: whole, board = '', onBoard = () => undefined, dispatch, onPrint, tab: tabIn, onTab, sel, hot, onHot, onPick, onOpenGroup, onMove, onZone, onNet, onBalance, onAdd, onRooms, focus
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
  onMove: (id: string, to: string) => void;
  onZone: (id: string, zone: string) => void;
  onNet: () => void;
  onBalance: () => void;
  onAdd: () => void;
  onRooms: () => void;
  focus?: MeasFocus;
}) {
  const { lib } = useLib();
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
  const rows = protocolRows(whole);
  const done = rows.filter(r => r.verdict !== 'none').length;
  const proto = p.proto ?? { date: '', device: '', by: '' };
  const today = localDay(useNow());
  const dateErr = protoDateErr(proto.date, p.acts, today);
  const tools = [...new Set(lib.brand.tools.filter(t => t.name.trim()).map(toolLabel))];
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
          <PanelPane a={a} sel={sel} hot={hot} onHot={onHot} onPick={onPick} onMove={onMove} onZone={onZone} aside={<PanelDash a={a} sel={sel} onOpen={onOpenGroup} onNet={board ? () => onOpenGroup(board) : onNet} onBalance={onBalance} />} />
        </div>}
      </TabPanel>
      <TabPanel scope="pnl" id="assembly" cur={bar} lazy>
        {empty
          ? <Empty className="rep-empty">Добавьте группу с приборами, и здесь появится сборка щитка: монтажная схема и шаги от корпуса и аппаратов до кабеля каждой группы.</Empty>
          : <BuildStepsView key={(tab === 'steps' ? 'steps' : 'all') + board} a={a} start={tab === 'steps' ? 0 : -1} />}
      </TabPanel>
      <TabPanel scope="pnl" id="meas" cur={bar}>
        <MeasBoard key={'mb-' + board} open={open && bar === 'meas'} a={a} dispatch={dispatch}>
          <details className="bd-help proto-d" open={protoOpen} onToggle={e => setProtoOpen(e.currentTarget.open)}>
            <summary>Данные протокола{proto.date || proto.by || proto.device ? ': ' + [proto.date ? ymd(proto.date) : '', proto.by, proto.device].filter(Boolean).join(', ') : ''}</summary>
            <div className="meta-grid">
              <Field id="pDate" label="Дата замеров"><input id="pDate" type="date" min={p.acts?.start || DATE_MIN} max={today} {...errAttrs(dateErr, 'e-pDate')} value={proto.date} onChange={e => dispatch({ t: 'proto', field: 'date', value: e.target.value })} /><Err e={dateErr} id="e-pDate" /></Field>
              <Field id="pBy" label="Измерения выполнил"><input id="pBy" type="text" maxLength={80} autoComplete="off" value={proto.by} onChange={e => dispatch({ t: 'proto', field: 'by', value: e.target.value })} /></Field>
              <Field id="pDev" label="Прибор, номер, поверка" wide><input id="pDev" type="text" maxLength={120} autoComplete="off" list={tools.length ? 'pDevL' : undefined} value={proto.device} onChange={e => dispatch({ t: 'proto', field: 'device', value: e.target.value })} />{tools.length > 0 && <datalist id="pDevL">{tools.map(t => <option key={t} value={t} />)}</datalist>}</Field>
            </div>
          </details>
        </MeasBoard>
      </TabPanel>
    </Sheet>
  );
}
