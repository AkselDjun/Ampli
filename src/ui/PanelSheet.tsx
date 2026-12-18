import { useEffect, useState } from 'react';
import type { Calc, Project } from '../core/types';
import type { Action } from '../store/reducer';
import { ymd } from '../core/format';
import { protocolRows } from '../core/protocol';
import { toolLabel } from '../core/profile';
import { useLib } from '../store/LibContext';
import { Err, Seg, Sheet, TabPanel, Tabs, errAttrs } from './common';
import { DATE_MIN, protoDateErr } from '../core/limits';
import { localDay } from '../core/acts';
import { useNow } from './now';
import { Button, Field } from './kit';
import { Empty } from './fields';
import { PanelPane, PanelSel, Summary } from './Side';
import { SumBox } from './Overview';
import { AssemblyView } from './AssemblyView';
import { BuildStepsView } from './BuildSteps';
import { MeasBoard } from './MeasBoard';
import type { PrintMode } from './WorkSheet';
import '../styles/report.css';
import '../styles/panelsheet.css';

export interface MeasFocus {
  id: 'pDate' | 'pDev';
  n: number;
}

const BUILD: Record<'assembly' | 'steps', { mode: PrintMode; label: string; note: string; doc: string }> = {
  assembly: { mode: 'assembly', label: 'Печать листа сборки', note: 'Лист для сборки щитка на столе', doc: 'лист сборки' },
  steps: { mode: 'steps', label: 'Печать шагов', note: 'Каждый шаг на своём листе', doc: 'шаги сборки' }
};

export function PanelSheet({
  open, onClose, p, a, dispatch, onPrint, tab: tabIn, onTab, sel, hot, onHot, onPick, onOpenGroup, onMove, onZone, onNet, onBalance, focus
}: {
  open: boolean;
  onClose: () => void;
  p: Project;
  a: Calc;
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
  const rows = protocolRows(a);
  const done = rows.filter(r => r.verdict !== 'none').length;
  const proto = p.proto ?? { date: '', device: '', by: '' };
  const today = localDay(useNow());
  const dateErr = protoDateErr(proto.date, p.acts, today);
  const tools = [...new Set(lib.brand.tools.filter(t => t.name.trim()).map(toolLabel))];
  const empty = !a.rows.some(x => x.r.In);
  const buildTab = tab === 'steps' ? 'steps' : 'assembly';
  const bar = tab === 'steps' ? 'assembly' : tab;
  const pr = BUILD[buildTab];
  return (
    <Sheet open={open} onClose={onClose} title="Щиток" tourId="panel" kind="page" name="panel" sub={p.name || 'Без названия'} footer={bar === 'assembly' ? (
      <>
        <span className="foot-st">{empty ? 'Добавьте группу с приборами, чтобы напечатать ' + pr.doc : pr.note}</span>
        <Button key={pr.mode} variant="primary" disabled={empty} onClick={() => onPrint(pr.mode)}>{pr.label}</Button>
      </>
    ) : undefined} bar={<Tabs scope="pnl" label="Разделы щитка" cur={bar} onChange={setTab} items={[{ id: 'board', label: 'Состав' }, { id: 'assembly', label: 'Сборка' }, { id: 'meas', label: rows.length ? 'Замеры ' + done + '/' + rows.length : 'Замеры' }]} />} tip="«Состав» показывает щиток по рядам: нажмите на аппарат, чтобы увидеть его группы. «Сборка» даёт монтажную схему и порядок сборки по шагам. В «Замерах» нажмите на автомат и введите результаты: зелёный рычажок соответствует, красный нет, серый ещё не измерено.">
      <TabPanel scope="pnl" id="board" cur={bar}>
        <div className="pnl-board">
          <PanelPane a={a} sel={sel} hot={hot} onHot={onHot} onPick={onPick} onMove={onMove} onZone={onZone} />
          <div className="pp-side">
            <PanelSel a={a} sel={sel} onOpen={onOpenGroup} />
            <SumBox a={a} onNet={onNet} />
            <Summary a={a} solo onBalance={onBalance} />
          </div>
        </div>
      </TabPanel>
      <TabPanel scope="pnl" id="assembly" cur={bar} lazy>
        <div className="pnl-mode">
          <Seg name="pnl-build" label="Вид сборки" value={buildTab} items={[['assembly', 'Монтажная схема'], ['steps', 'По шагам']]} onChange={setTab} />
        </div>
        {empty
          ? <Empty className="rep-empty">{buildTab === 'steps' ? 'Добавьте группу с приборами, и здесь появится сборка щитка по шагам: от корпуса и аппаратов до кабеля каждой группы.' : 'Добавьте группу с приборами, и здесь появится порядок сборки щитка: монтажная схема, ряды, гребёнки, шины и подключение кабелей.'}</Empty>
          : buildTab === 'steps' ? <BuildStepsView a={a} /> : <AssemblyView a={a} />}
      </TabPanel>
      <TabPanel scope="pnl" id="meas" cur={bar}>
        <MeasBoard open={open && bar === 'meas'} a={a} dispatch={dispatch}>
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
