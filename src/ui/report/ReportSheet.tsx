import { useEffect, useRef, useState } from 'react';
import type { Calc, Project } from '../../core/types';
import type { Action } from '../../store/reducer';
import { reportText } from '../../core/report';
import { usePriceBook } from '../priceBook';
import { Sheet, TabPanel, Tabs } from '../common';
import { Button } from '../kit';
import { Empty } from '../fields';
import { toast, toastOk } from '../toast';
import { AssemblyView } from '../AssemblyView';
import { BuildStepsView } from '../BuildSteps';
import type { PrintMode } from '../WorkSheet';
import { REPORT_TABS, reportTab } from './tabs';
import type { ReportTabId } from './tabs';
import { GroupsTab } from './GroupsTab';
import { SchemeTab } from './SchemeTab';
import { EstimateTab } from './EstimateTab';
import { NotesTab } from './NotesTab';
import '../../styles/report.css';

export function ReportSheet({
  open, onClose, p, a, onPrint, onShop, dispatch, tab: tabIn, onTab
}: {
  open: boolean;
  onClose: () => void;
  p: Project;
  a: Calc;
  dispatch: (x: Action) => void;
  tab?: string;
  onPrint: (m: PrintMode) => void;
  onShop: () => void;
  onTab?: (tab: string) => void;
}) {
  const book = usePriceBook(p, a);
  const [fallback, setFallback] = useState<string | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const [ownTab, setOwnTab] = useState(tabIn ?? 'groups');
  const cur = reportTab(tabIn ?? ownTab);
  const empty = !a.rows.some(x => x.r.In);
  const bad = a.rows.some(x => !x.r.empty && x.r.status === 'bad');
  useEffect(() => {
    if (fallback !== null && ta.current) {
      ta.current.focus();
      ta.current.select();
    }
  }, [fallback]);
  const setTab = (t: string) => {
    setOwnTab(t);
    onTab?.(t);
  };
  const copy = async () => {
    const txt = reportText(p, a, book.prices);
    try {
      await navigator.clipboard.writeText(txt);
      setFallback(null);
      toastOk('Отчёт скопирован');
    } catch (e) {
      void e;
      setFallback(txt);
      toast('Текст выделен, скопируйте его вручную');
    }
  };
  const pr = cur.print;
  const body = (id: ReportTabId) => {
    if (id === 'groups') return <GroupsTab a={a} empty={empty} />;
    if (empty && reportTab(id).empty) return null;
    if (id === 'scheme') return <SchemeTab p={p} a={a} />;
    if (id === 'assembly') return <AssemblyView a={a} />;
    if (id === 'steps') return <BuildStepsView a={a} />;
    if (id === 'estimate') return <EstimateTab p={p} a={a} dispatch={dispatch} onShop={onShop} onPrint={onPrint} />;
    return <NotesTab p={p} />;
  };
  return (
    <Sheet open={open} onClose={onClose} title="Отчёт и спецификация" tourId="report" kind="page" sub={p.name || 'Без названия'} footer={(
      <>
        <span className="foot-st">{empty ? 'Добавьте группу с приборами, чтобы напечатать ' + pr.doc : pr.note}</span>
        {pr.mode === 'report' && <Button key="copy" disabled={empty} onClick={copy}>Скопировать отчёт</Button>}
        <Button key={pr.mode} variant="primary" disabled={empty} onClick={() => onPrint(pr.mode)}>{pr.label}</Button>
      </>
    )} bar={<Tabs scope="rep" label="Разделы отчёта" cur={cur.id} onChange={setTab} items={REPORT_TABS.map(t => ({ id: t.id, label: t.label, ...(t.id === 'groups' && a.rows.length ? { n: a.rows.length } : {}), ...(t.id === 'groups' && bad ? { dot: 'есть нарушения' } : {}) }))} />}>
      {fallback !== null && <textarea ref={ta} readOnly value={fallback} aria-label="Текст отчёта" />}
      {REPORT_TABS.map(t => (
        <TabPanel key={t.id} scope="rep" id={t.id} cur={cur.id} lazy>
          {empty && t.empty && <Empty className="rep-empty">{t.empty}</Empty>}
          {body(t.id)}
        </TabPanel>
      ))}
    </Sheet>
  );
}
