import { Suspense, useMemo, useRef, useState } from 'react';
import type { Calc, Project } from '../../core/types';
import type { Part, PartAct, PartPointKind } from '../../core/partdata';
import type { MapEdit, MapSide } from '../../core/partmap';
import { addSpot, dropSpot, leftOf, mapFull, moveSpot, putSpot, setSpot, spotAt, spotsOf, viewPlan } from '../../core/partmap';
import { PLAN_GRID } from '../../core/planpoints';
import { putPanel } from '../../core/planedit';
import { canFlat } from '../../core/roomplan';
import type { Target } from '../../core/planedit';
import { lineName } from '../../core/partcheck';
import { lineNo } from '../../core/partpanel';
import { NO_ROOM } from '../../core/partedit';
import type { Action } from '../../store/reducer';
import { FloorPlan, FlatView } from '../parts';
import { Seg, Sheet } from '../common';
import { Button } from '../kit';
import { IconDown } from '../Icons';
import { Glyph } from '../floorplan/PlanArt';
import { PlanCanvas } from '../floorplan/PlanCanvas';
import { usePlanImage } from '../floorplan/usePlanImage';
import { currentToast, dismissToast, toastBack, toastBad } from '../toast';
import { ACT, ActTag, Picks } from './bits';
import { KIND } from './kinds';
import { badgesOf, groupsOf, markText, nosOf, skinOf } from './mapSkin';
import '../../styles/floorplan.css';
import '../../styles/partmap.css';
import '../../styles/part.css';

type Mode = 'points' | 'diff' | 'flat';
type Brush = { k: 'left'; id: string; to: boolean } | { k: 'add' } | { k: 'panel' } | { k: 'none' };

const KINDS: readonly (readonly [PartPointKind, string])[] = [['s', KIND.s.one], ['w', KIND.w.one], ['l', KIND.l.one], ['o', KIND.o.one]];
const ACTS: readonly (readonly [PartAct, string])[] = (['keep', 'swap', 'move', 'off', 'new'] as const).map(a => [a, ACT[a].sign + ' ' + ACT[a].name] as const);
const SIDES: [MapSide, string][] = [['was', 'Было'], ['now', 'Стало'], ['diff', 'Изменения']];
const NONE: number[] = [];
const nothing = () => undefined;

export function PartMap({ p, a, dispatch, onClose }: { p: Project & { part: Part }; a: Calc; dispatch: (x: Action) => void; onClose: () => void }) {
  const { part, plan } = p;
  const [base, setBase] = useState(!plan);
  const [at, setAt] = useState(0);
  const [mode, setMode] = useState<Mode>('points');
  const [brush, setBrush] = useState<Brush | null>(null);
  const [k, setK] = useState<PartPointKind>('s');
  const [act, setAct] = useState<PartAct>('new');
  const [sel, setSel] = useState<string | null>(null);
  const [pick3, setPick3] = useState('');
  const [split, setSplit] = useState(50);
  const [only, setOnly] = useState(false);
  const [side, setSide] = useState<MapSide>('diff');
  const [up, setUp] = useState(false);
  const back = useRef<number | undefined>(undefined);
  const i = plan ? Math.min(at, plan.levels.length - 1) : 0;
  const lv = plan?.levels[i];
  const pic = usePlanImage(lv?.img);
  const edge = (split / 100) * (PLAN_GRID + 1);
  const what: MapSide = mode === 'points' ? 'all' : mode === 'flat' ? side : only ? 'diff' : 'now';
  const cut = mode === 'diff' && !only ? edge : 0;
  const view = useMemo(() => (plan ? viewPlan(part, plan, what, cut) : null), [part, plan, what, cut]);
  if (base || !plan || !lv || !view) {
    return <Suspense fallback={null}><FloorPlan open base onClose={() => (plan ? setBase(false) : onClose())} p={p} a={a} sel={null} dispatch={dispatch} onPrint={nothing} /></Suspense>;
  }
  const edit = (next: Partial<MapEdit>, said?: string) => {
    const was = { part, plan };
    const run = (v: Partial<MapEdit>) => dispatch({ t: 'edit', id: p.id, run: q => ({ ...q, ...v }) });
    run(next);
    if (back.current !== undefined) dismissToast(back.current);
    back.current = undefined;
    if (!said) return;
    toastBack(said, () => run(was));
    back.current = currentToast()?.id;
  };
  const left = leftOf(part, plan);
  const wish = brush?.k === 'left' ? left.find(r => r.q.id === brush.id && r.to === brush.to) ?? left.find(r => r.q.id === brush.id) : undefined;
  const now: Brush = brush && (brush.k !== 'left' || wish) ? brush : left.length ? { k: 'left', id: left[0].q.id, to: left[0].to } : { k: 'none' };
  const row = now.k === 'left' ? wish ?? left[0] : undefined;
  const total = part.points.reduce((s, q) => s + q.n, 0);
  const done = spotsOf(part, plan).length;
  const cur = sel ? spotAt(part, plan, sel) : undefined;
  const nos = nosOf(part, view.lines);
  const has3 = canFlat(lv);
  const placed = lv.panels.some(q => !q.board);
  const tap = (x: number, y: number) => {
    if (mode !== 'points') return;
    if (now.k === 'none') {
      setSel(null);
      return;
    }
    if (now.k === 'panel') {
      edit({ plan: putPanel(plan, i, '', x, y) }, placed ? 'Щиток переставлен' : undefined);
      setBrush(null);
      return;
    }
    if (mapFull(plan, i)) {
      toastBad('На плане этажа уже 200 точек, это предел');
      return;
    }
    setSel(null);
    setUp(false);
    if (now.k === 'add') {
      const next = addSpot(part, plan, i, k, act, x, y);
      if (next) edit(next);
      else toastBad('Больше точек добавить нельзя. Удалите лишние в «Работах»');
      return;
    }
    const next = row && putSpot(part, plan, i, row.q.id, x, y, row.to);
    if (next) edit({ plan: next });
  };
  const move = (t: Target, x: number, y: number) => {
    if (t.k === 'panel') edit({ plan: putPanel(plan, i, t.board, x, y) });
    if (t.k === 'pt') edit({ plan: moveSpot(plan, t.id, x, y) });
  };
  const drop = (t: Target) => {
    if (t.k === 'panel') edit({ plan: { ...plan, levels: plan.levels.map((q, n) => (n === i ? { ...q, panels: q.panels.filter(z => z.board !== t.board) } : q)) } }, 'Щиток убран с плана');
    if (t.k !== 'pt') return;
    setSel(null);
    edit({ plan: dropSpot(part, plan, t.id) }, 'Точка убрана с плана, в работах она осталась');
  };
  const show = (t: Target | null) => {
    const id = t?.k === 'pt' ? t.id : null;
    setSel(id);
    setUp(!!id);
  };
  const go = (m: Mode) => {
    setMode(m);
    setSel(null);
    setUp(false);
  };
  const hint = mode === 'diff' ? (only ? 'Показаны только точки, которые меняются. Стрелка ведёт на новое место' : 'Тяните ползунок: слева от линии было, справа стало')
    : mode === 'flat' ? 'Знак у точки показывает, что с ней делаем'
    : now.k === 'panel' ? 'Нажмите на место щитка'
    : now.k === 'add' ? 'Нажмите, где будет точка: ' + KIND[k].one.toLowerCase() + ', ' + ACT[act].name.toLowerCase()
    : row ? (row.to ? 'Нажмите на новое место: ' : 'Нажмите, где стоит: ') + (row.q.name || KIND[row.q.k].one).toLowerCase() + ', ' + (row.q.zone || NO_ROOM).toLowerCase()
    : total ? 'Все точки на плане. Нажмите на точку, чтобы изменить её' : 'Выберите «Новая точка» и нажмите на план';
  const tab = (x: { on: boolean; key: string; label: string; body: React.ReactNode; run: () => void }) => (
    <button key={x.key} type="button" className="chip pm-chip" aria-pressed={x.on} aria-label={x.label} onClick={() => { setSel(null); setUp(false); x.run(); }}>{x.body}</button>
  );
  const mark = cur && view.marks.get(sel ?? '');
  const lines = cur ? part.lines.filter(l => l.act !== 'off' || l.id === cur.q.line) : [];
  const wires = view.wires.length > 0;
  return (
    <Sheet
      open
      onClose={onClose}
      name="part-map"
      title="План работ"
      sub={p.name || 'Без названия'}
      bar={plan.levels.length > 1 ? <div className="fp-floors" role="group" aria-label="Этажи">{plan.levels.map((q, n) => <button key={q.id} type="button" className="chip" aria-pressed={n === i} onClick={() => { setAt(n); setSel(null); }}>{q.name}</button>)}</div> : undefined}
      footer={<><span className="foot-st" role="status">Точек на плане: <b>{done}</b> из {total}</span><Button onClick={() => { setSel(null); setBase(true); }}>Стены и масштаб</Button><Button variant="primary" onClick={onClose}>Готово</Button></>}
    >
      <div className={'fp pm' + (up ? ' up' : '')} data-mode={mode}>
        <div className="fp-main">
          <div className="fp-bar">
            <div className="fp-mode"><Seg<Mode> name="pm-mode" label="Что показать" value={mode} items={[['points', 'Точки'], ['diff', 'Было и стало'], ['flat', '3D']]} onChange={go} /></div>
            <p className="fp-hint" role="status">{hint}</p>
            {mode === 'points' && (
              <div className="pm-tray" role="group" aria-label="Что поставить на план">
                {left.map(r => tab({
                  key: r.q.id + r.to,
                  on: now.k === 'left' && row === r,
                  label: (r.q.name || KIND[r.q.k].one) + ', ' + (r.q.zone || NO_ROOM) + ', ' + (r.to ? 'новое место' : ACT[r.q.act].name.toLowerCase()) + ', осталось ' + r.n,
                  body: <><Glyph k={r.q.k} /><span>{r.q.name || (r.n > 1 ? KIND[r.q.k].many : KIND[r.q.k].one)}{r.n > 1 && ' ×' + r.n}<small>{r.to ? 'новое место' : ACT[r.q.act].sign + ' ' + (r.q.zone || NO_ROOM)}</small></span></>,
                  run: () => setBrush({ k: 'left', id: r.q.id, to: r.to })
                }))}
                {tab({ key: 'add', on: now.k === 'add', label: 'Новая точка', body: '+ Новая точка', run: () => { setBrush({ k: 'add' }); setUp(true); } })}
                {tab({ key: 'panel', on: now.k === 'panel', label: placed ? 'Переставить щиток' : 'Поставить щиток', body: <><Glyph k="panel" />Щиток</>, run: () => setBrush({ k: 'panel' }) })}
              </div>
            )}
            {mode === 'diff' && (
              <div className="pm-cmp">
                <label className="pw-tick"><input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} /><span>Только изменения</span></label>
                {!only && (
                  <div className="pw-cmp-r">
                    <span aria-hidden="true">Было</span>
                    <input type="range" min={0} max={100} step={5} value={split} aria-label="Граница между «Было» и «Стало»" aria-valuetext={split === 0 ? 'Видно, что станет' : split === 100 ? 'Видно, что было' : 'Слева было, справа станет'} onChange={e => setSplit(Number(e.target.value))} />
                    <span aria-hidden="true">Стало</span>
                  </div>
                )}
              </div>
            )}
            {mode === 'flat' && has3 && <div className="pm-cmp"><Seg<MapSide> name="pm-side" label="Что показать в 3D" value={side} items={SIDES} onChange={v => { setSide(v); setPick3(''); }} /></div>}
          </div>
          {pic.lost && <div className="fp-lost"><span>Снимок плана остался на другом устройстве. Точки на месте.</span></div>}
          {mode !== 'flat' ? (
            <PlanCanvas
              plan={view.plan} i={i} lines={view.lines} nos={nos} url={pic.url} all={false}
              tool={mode === 'points' && now.k !== 'none' ? (now.k === 'panel' ? 'panel' : 's') : 'sel'}
              active={null} sel={sel ? { k: 'pt', id: sel } : null} draft={NONE} path={NONE} bent={false} walls={false}
              place={mode !== 'points' || now.k === 'none' ? '' : now.k === 'panel' ? 'Поставить щиток в центре' : 'Поставить точку в центре'}
              skin={skinOf(view, i, cut)} still={mode === 'diff'}
              onTap={tap} onRect={nothing} onSel={show} onMove={mode === 'points' ? move : nothing} onDrop={mode === 'points' ? drop : nothing}
            />
          ) : has3 ? (
            <Suspense fallback={<div className="v3" />}><FlatView plan={view.plan} i={i} lines={view.lines} groups={groupsOf(nos, view.lines)} badges={badgesOf(view)} sel={pick3} onSel={setPick3} bare={part.net.method === 'open'} /></Suspense>
          ) : (
            <div className="pl-stage pm-no"><p>Для 3D нужны масштаб и хотя бы одна обведённая комната.</p><Button variant="tonal" onClick={() => setBase(true)}>Обвести комнату</Button></div>
          )}
        </div>
        <aside className="fp-side" aria-label="Точка и обозначения">
          <button type="button" className="fp-grip" aria-expanded={up} onClick={() => setUp(!up)}><IconDown />{up ? 'Свернуть' : 'Обозначения и настройки'}</button>
          {cur && (
            <section className="fp-sec fp-sel" aria-label="Выбранная точка">
              <h3>{cur.q.name || KIND[cur.q.k].one}</h3>
              <p className="fp-note">{cur.q.zone || NO_ROOM}{mark && ', ' + markText(mark)}</p>
              {mode === 'points' && (
                <>
                  <Picks label="Что делаем" value={cur.q.act} items={ACTS} onPick={v => { const next = setSpot(part, plan, cur.id, { act: v }); edit(next); setSel(cur.id); if (v === 'move') { const own = spotAt(next.part, next.plan, cur.id); if (own) setBrush({ k: 'left', id: own.q.id, to: true }); setUp(false); } }} />
                  {lines.length > 0 && <Picks<string> chips label="Линия" value={cur.q.line ?? ''} items={[...lines.map((l): readonly [string, string] => [l.id, lineNo(part, l.id) + ' ' + lineName(l)]), ['', 'Не знаю']]} onPick={v => edit(setSpot(part, plan, cur.id, { line: v || undefined }))} />}
                  <div className="fp-acts"><Button size="sm" onClick={() => drop({ k: 'pt', id: sel ?? '' })}>Убрать с плана</Button><Button size="sm" variant="ghost" onClick={() => show(null)}>Закрыть</Button></div>
                </>
              )}
            </section>
          )}
          {!cur && mode === 'points' && now.k === 'add' && (
            <section className="fp-sec" aria-label="Новая точка">
              <h3>Новая точка</h3>
              <Picks label="Что ставим" value={k} items={KINDS} onPick={setK} />
              <Picks label="Что делаем" value={act} items={ACTS} onPick={setAct} />
              <p className="fp-note">Помещение возьмётся с плана. Точка появится и в «Работах».</p>
              {left.length > 0 && <div className="fp-acts"><Button size="sm" variant="ghost" onClick={() => setBrush(null)}>К точкам из списка</Button></div>}
            </section>
          )}
          <section className="fp-sec" aria-label="Обозначения">
            <h3>Обозначения</h3>
            <ul className="pm-key">
              {(['swap', 'move', 'off', 'new'] as const).map(x => <li key={x}><ActTag act={x} /><span>{ACT[x].hint}</span></li>)}
              <li><span>Без знака: точку не трогаем.</span></li>
            </ul>
            <p className="fp-note">{wires ? 'Кабель показан только новый, трасса примерная: по потолку под прямым углом.' : mode === 'diff' || mode === 'flat' ? '' : 'Новый кабель появится, когда на плане будут щиток, точки новой линии и масштаб.'} Где идёт старая проводка, план не знает: перед сверлением проверьте стену детектором.</p>
          </section>
        </aside>
      </div>
    </Sheet>
  );
}
