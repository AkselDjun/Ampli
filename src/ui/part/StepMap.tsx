import { Suspense, useMemo, useState } from 'react';
import type { Part } from '../../core/partdata';
import type { SitePlan } from '../../core/planpoints';
import type { PartStep } from '../../core/partsteps';
import { stepLooks } from '../../core/partmap';
import { canFlat } from '../../core/roomplan';
import { FlatView } from '../parts';
import { Seg } from '../common';
import { PlanCanvas } from '../floorplan/PlanCanvas';
import { usePlanImage } from '../floorplan/usePlanImage';
import { badgesOf, groupsOf, nosOf, skinOf } from './mapSkin';
import '../../styles/floorplan.css';
import '../../styles/partmap.css';

const NONE: number[] = [];
const nothing = () => undefined;

export function StepMap({ p, plan, s }: { p: Part; plan: SitePlan; s: PartStep }) {
  const view = useMemo(() => stepLooks(p, plan, s), [p, plan, s]);
  const home = Math.max(0, view.plan.levels.findIndex(lv => lv.pts.some(q => view.marks.get(q.id)?.hot)), view.plan.levels.some(lv => lv.pts.length) ? view.plan.levels.findIndex(lv => lv.pts.length) : 0);
  const [own, setOwn] = useState<number | null>(null);
  const [how, setHow] = useState<'plan' | 'flat'>('plan');
  const [sel, setSel] = useState('');
  const i = Math.min(own ?? home, plan.levels.length - 1);
  const lv = view.plan.levels[i];
  const pic = usePlanImage(lv.img);
  const nos = nosOf(p, view.lines);
  const skin = skinOf(view, i, 0, true);
  const point = lv.pts.find(q => q.id === sel);
  const mark = point && view.marks.get(point.id);
  const marks = [...view.marks.values()];
  const has3 = canFlat(lv);
  return (
    <section className="pm-step" aria-label="Шаг на плане">
      <div className="pm-step-h">
        <b>На плане</b>
        {has3 && <Seg<'plan' | 'flat'> name="pm-how" label="Как показать шаг" value={how} items={[['plan', 'План'], ['flat', '3D']]} onChange={v => { setHow(v); setSel(''); }} />}
      </div>
      {plan.levels.length > 1 && <div className="pm-step-f" role="group" aria-label="Этажи">{plan.levels.map((q, n) => <button key={q.id} type="button" className="chip" aria-pressed={n === i} onClick={() => { setOwn(n); setSel(''); }}>{q.name}</button>)}</div>}
      {how === 'flat' && has3
        ? <div className="v3-frame"><Suspense fallback={<div className="v3" />}><FlatView plan={view.plan} i={i} lines={view.lines} groups={groupsOf(nos, view.lines)} badges={badgesOf(view, true)} sel={sel} onSel={setSel} bare={p.net.method === 'open'} /></Suspense></div>
        : <PlanCanvas plan={view.plan} i={i} lines={view.lines} nos={nos} url={pic.url} all={false} tool="sel" active={null} sel={point ? { k: 'pt', id: point.id } : null} draft={NONE} path={NONE} bent={false} walls={false} place="" skin={skin} still onTap={() => setSel('')} onRect={nothing} onSel={t => setSel(t?.k === 'pt' ? t.id : '')} onMove={nothing} onDrop={nothing} />}
      {how === 'plan' && mark && point && <p role="status">{skin.label(mark, point)}</p>}
      <ul className="pm-legend">
        {marks.some(m => m.hot) && <li data-k="hot">Работаем сейчас</li>}
        {marks.some(m => m.power === 'off') && <li data-k="off">Отключено</li>}
        {marks.some(m => m.power === 'on') && <li data-k="on"><i aria-hidden="true">!</i>Под напряжением</li>}
        {marks.some(m => m.power === 'ask') && <li data-k="ask"><i aria-hidden="true">?</i>Линия неизвестна</li>}
      </ul>
      {s.dead !== 'none' && <p className="muted">План показывает линии по вашим записям. Перед работой проверьте каждую точку указателем напряжения.</p>}
    </section>
  );
}
