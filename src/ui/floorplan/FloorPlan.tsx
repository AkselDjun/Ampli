import { useEffect, useRef, useState } from 'react';
import type { Calc, Project } from '../../core/types';
import type { PlanLevel, PlanPoint, SitePlan } from '../../core/planpoints';
import { CEIL_DEF } from '../../core/planpoints';
import { isRoute, blankLevel, planLens, planRoutes } from '../../core/floorplan';
import type { LineLen } from '../../core/floorplan';
import type { Target } from '../../core/planedit';
import { MARK_FOR, dropLevel, dropTarget, levelName, moveTarget, placeLimit, planOf, planStep, putPanel, putPoint, setCal, setLevel, setLoop, setPoint, setRiser, turnLevel } from '../../core/planedit';
import { boardName, boardOf, numbered } from '../../core/boards';
import { nid } from '../../core/ids';
import { plural } from '../../core/format';
import type { Action } from '../../store/reducer';
import type { PrintMode } from '../WorkSheet';
import { Sheet } from '../common';
import { Button } from '../kit';
import { IconPrint } from '../Icons';
import { useStable } from '../hold';
import { toast, toastBad, toastOk } from '../toast';
import type { Tool } from './PlanCanvas';
import { PlanCanvas } from './PlanCanvas';
import { Glyph, MARK_NAME } from './PlanArt';
import { LineBox, LineList, PlanSettings, ScaleBox, SelBox } from './PlanSide';
import { PlanStart } from './PlanStart';
import type { PlanImage } from './planImage';
import { imageFail, turnPlanImage } from './planImage';
import { usePlanImage } from './usePlanImage';
import { hintText, isMark } from './planText';
import '../../styles/floorplan.css';

const TOOL_NAME: Record<Tool, string> = { sel: 'Выбор', ...MARK_NAME, panel: 'Щиток', riser: 'Стояк', scale: 'Масштаб' };
const NO_LEVEL: PlanLevel = { id: '', name: '', ratio: 1, ceil: 0, panels: [], pts: [], boxes: [] };

export function FloorPlan({ open, onClose, p, a, sel: active, dispatch, onPrint }: {
  open: boolean;
  onClose: () => void;
  p: Project;
  a: Calc;
  sel: string | null;
  dispatch: (x: Action) => void;
  onPrint: (m: PrintMode) => void;
}) {
  const plan = p.plan;
  const house = p.cfg.obj === 'house';
  const [at, setAt] = useState(0);
  const [tool, setTool] = useState<Tool | null>(null);
  const [sel, setSel] = useState<Target | null>(null);
  const [draft, setDraft] = useState<number[]>([]);
  const [all, setAll] = useState(true);
  const [adding, setAdding] = useState<'level' | 'image' | null>(null);
  const [busy, setBusy] = useState(false);
  const i = plan ? Math.min(at, plan.levels.length - 1) : 0;
  const lv = plan?.levels[i] ?? NO_LEVEL;
  const pic = usePlanImage(lv.img);
  const rows = numbered(a);
  const nos = new Map(rows.map(n => [n.x.l.id, n.no]));
  const line = p.lines.find(l => l.id === active) ?? null;
  const routes = planRoutes(plan, p.lines);
  const board = line?.feed ? line.id : line ? boardOf(p.lines, line.id) : '';
  const step = plan ? planStep(plan, i, board) : 'points';
  const feedDone = !!line?.feed && isRoute(routes.get(line.id));
  const auto: Tool = step !== 'points' ? step : !line || feedDone ? 'sel' : line.feed ? 'panel' : MARK_FOR[line.type];
  const cur: Tool = tool ?? auto;

  const commit = useStable((next: SitePlan | undefined, more?: Record<string, LineLen>) => dispatch({ t: 'sitePlan', plan: next, lens: { ...planLens(p.plan, next, p.lines), ...more } }));
  const resync = useStable(() => {
    if (!p.plan) return;
    const lens = planLens(p.plan, p.plan, p.lines);
    if (Object.keys(lens).length) dispatch({ t: 'sitePlan', plan: p.plan, lens });
  });
  const key = p.lines.map(l => l.id + l.type + (l.board ?? '') + (l.lenTyp ? 't' : '')).join('|');
  useEffect(() => { if (open) resync(); }, [open, key, resync]);

  const side = useRef<HTMLElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const toTop = () => { if (side.current) side.current.scrollTop = 0; };

  const drop = (t: Target) => {
    if (!plan) return;
    const was = plan;
    const own = t.k !== 'box' || lv.boxes.some(b => b.line === t.line);
    if (!own) return;
    commit(dropTarget(plan, i, t));
    setSel(null);
    main.current?.focus({ preventScroll: true });
    if (t.k === 'box') return;
    toast(t.k === 'pt' ? 'Точка удалена' : t.k === 'panel' ? 'Щиток убран с плана' : t.k === 'riser' ? 'Стояк убран' : 'Масштаб убран', { label: 'Вернуть', run: () => commit(was) });
  };
  const choose = (t: Tool) => {
    setTool(t);
    setDraft([]);
    setSel(t === 'scale' && lv.cal?.[4] ? { k: 'cal', end: 1 } : null);
  };
  const tap = (x: number, y: number) => {
    if (!plan) return;
    if (cur === 'sel') {
      setSel(null);
      return;
    }
    if (cur === 'scale') {
      setSel(null);
      setDraft(draft.length === 2 ? [...draft, x, y] : [x, y]);
      toTop();
      return;
    }
    if (cur === 'panel') {
      commit(putPanel(plan, i, board, x, y));
      setSel({ k: 'panel', board });
      setTool(null);
      return;
    }
    if (cur === 'riser') {
      commit(setRiser(plan, i, x, y));
      setSel({ k: 'riser' });
      setTool(null);
      return;
    }
    if (!line || line.feed) {
      toastBad(p.lines.some(l => !l.feed) ? 'Выберите группу в списке, чтобы поставить её точку' : 'Сначала добавьте группу');
      return;
    }
    const full = placeLimit(plan, i, line.id);
    if (full) {
      toastBad(full === 'line' ? 'У группы уже 60 точек, это предел. Разделите группу' : 'На плане этажа уже 200 точек, это предел');
      return;
    }
    const used = new Set(plan.levels.flatMap(q => q.pts.filter(z => z.line === line.id).map(z => (z.t ?? '').trim())));
    const next = line.type === 'power' && cur !== 'w' ? line.apps.map(q => q.name.trim()).find(q => q && !used.has(q)) : undefined;
    const pt: PlanPoint = { id: nid(), k: cur, line: line.id, x, y, ...(next ? { t: next.slice(0, 40) } : {}) };
    commit(putPoint(plan, i, pt));
    setSel({ k: 'pt', id: pt.id });
  };
  const scale = (mm: number) => {
    if (!plan) return;
    const c = draft.length === 4 ? draft : lv.cal;
    if (!c) return;
    commit(setCal(plan, i, [c[0], c[1], c[2], c[3], mm]));
    if (draft.length !== 4) return;
    setDraft([]);
    setSel(null);
    setTool(null);
  };
  const pickLine = (id: string) => {
    dispatch({ t: 'select', id });
    setTool(null);
    setSel(null);
    setDraft([]);
    if (!plan) return;
    const home = plan.levels.findIndex(q => q.pts.some(z => z.line === id) || q.panels.some(z => z.board === id));
    if (home >= 0 && !lv.pts.some(z => z.line === id)) setAt(home);
  };
  const go = (n: number) => {
    setAt(n);
    setSel(null);
    setDraft([]);
    setTool(null);
  };
  const addSheet = (next: PlanLevel) => {
    commit(planOf(plan, next));
    setAt(plan ? plan.levels.length : 0);
    setAdding(null);
    setSel(null);
    setDraft([]);
    setTool(null);
  };
  const onImage = (x: PlanImage) => {
    if (adding === 'image' && plan) {
      commit(setLevel(plan, i, x));
      setAdding(null);
      toastOk(pic.lost ? 'Снимок вернулся на место' : 'Снимок заменён. Проверьте масштаб и точки');
      return;
    }
    addSheet({ id: nid(), name: levelName(plan, house), ...x, ceil: plan?.levels[0].ceil ?? CEIL_DEF, panels: [], pts: [], boxes: [] });
  };
  const turn = async () => {
    if (!plan) return;
    let img: PlanImage | null = null;
    if (lv.img) {
      setBusy(true);
      try {
        img = await turnPlanImage(lv.img);
      } catch (e) {
        toastBad(pic.lost ? 'Сначала верните снимок плана' : imageFail(e));
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    const next = turnLevel(lv);
    commit(setLevel(plan, i, img ? { ...next, img: img.img } : next));
    setSel(null);
    setDraft([]);
  };
  const dropPlan = () => {
    const was = plan;
    commit(undefined);
    setSel(null);
    setTool(null);
    setAt(0);
    toast('План удалён. Длины остались типовыми', { label: 'Вернуть', run: () => commit(was) });
  };
  const dropSheet = () => {
    if (!plan) return;
    const was = plan;
    commit(dropLevel(plan, i));
    go(Math.max(0, i - 1));
    toast('Удалено: ' + lv.name, { label: 'Вернуть', run: () => commit(was) });
  };

  const panelName = board ? 'щиток «' + boardName(p.lines.find(l => l.id === board) ?? { name: '' }) + '»' : 'главный щиток';
  const tools: Tool[] = ['sel', 's', 'w', 'l', 'o', 'panel', ...(plan && (plan.levels.length > 1 || lv.riser) ? ['riser' as Tool] : []), 'scale'];
  const byPlan = p.lines.filter(l => l.byPlan).length;
  const starting = !plan || adding !== null;
  const footer = starting ? undefined : (
    <>
      <span className="foot-st" role="status">Длины по плану: <b>{byPlan}</b> из {p.lines.length} {plural(p.lines.length, ['группы', 'групп', 'групп'])}</span>
      <Button disabled={!plan.levels.some(q => q.pts.length || q.panels.length)} onClick={() => onPrint('plan')}><IconPrint />Напечатать план</Button>
      <Button variant="primary" onClick={onClose}>Готово</Button>
    </>
  );
  const bar = plan && !adding && plan.levels.length > 1 ? (
    <div className="fp-floors" role="group" aria-label="Этажи">
      {plan.levels.map((q, k) => <button key={q.id} type="button" className="chip" aria-pressed={k === i} onClick={() => go(k)}>{q.name}</button>)}
    </div>
  ) : undefined;
  return (
    <Sheet open={open} onClose={onClose} title={house ? 'План дома' : 'План квартиры'} name="floor-plan" sub={p.name || 'Без названия'} bar={bar} footer={footer} tip="Поставьте на план щиток, розетки, выключатели и светильники. Трассы пройдут параллельно стенам, длины линий, отводы и коробки посчитаются по масштабу и сразу попадут в расчёт и смету.">
      {!plan || adding ? (
        <PlanStart key={adding ?? 'new'} house={house} more={adding === 'level'} onImage={onImage} onBlank={(w, h) => {
          if (adding === 'image' && plan) {
            const { img: _i, ...rest } = lv;
            void _i;
            const fresh = blankLevel(lv.id, lv.name, w, h);
            commit({ ...plan, levels: plan.levels.map((q, k) => (k === i ? { ...rest, ratio: fresh.ratio, cal: fresh.cal } : q)) });
            setAdding(null);
          } else addSheet(blankLevel(nid(), levelName(plan, house), w, h));
        }} onCancel={adding ? () => setAdding(null) : undefined} />
      ) : (
        <div className="fp">
          <div className="fp-main" ref={main} tabIndex={-1}>
            <div className="fp-tools" role="radiogroup" aria-label="Что поставить на план">
              {tools.map(t => (
                <label key={t} className="fp-tool" data-tip={TOOL_NAME[t]}>
                  <input type="radio" name="fp-tool" checked={cur === t} onChange={() => choose(t)} />
                  <Glyph k={t} />
                  <span>{TOOL_NAME[t]}</span>
                </label>
              ))}
            </div>
            <p className="fp-hint" role="status">{hintText(cur, draft.length / 2, line && !line.feed ? nos.get(line.id) ?? '' : '', panelName)}</p>
            {pic.lost && (
              <div className="fp-lost">
                <span>Снимок плана остался на другом устройстве. Точки и длины на месте.</span>
                <Button size="sm" variant="tonal" onClick={() => setAdding('image')}>Приложить снимок</Button>
              </div>
            )}
            <PlanCanvas
              plan={plan}
              i={i}
              lines={p.lines}
              nos={nos}
              url={pic.url}
              all={all}
              tool={cur}
              active={active}
              sel={sel}
              draft={draft}
              place={cur === 'sel' ? '' : isMark(cur) ? 'Поставить точку в центре' : 'Отметить в центре'}
              onTap={tap}
              onSel={t => { setSel(t); if (t) toTop(); if (t?.k === 'pt') { const id = lv.pts.find(q => q.id === t.id)?.line; if (id && id !== active) dispatch({ t: 'select', id }); } }}
              onMove={(t, x, y) => commit(moveTarget(plan, i, t, x, y))}
              onDrop={drop}
            />
            <label className="fp-all"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /><span>Трассы всех групп</span></label>
          </div>
          <aside className="fp-side" ref={side} aria-label="Настройки плана и группы">
            {draft.length === 4 && <ScaleBox onScale={scale} onCancel={() => setDraft([])} />}
            {sel && draft.length < 4 && (
              <SelBox
                key={sel.k === 'pt' ? sel.id : sel.k + ('board' in sel ? sel.board : '')}
                sel={sel}
                lv={lv}
                lines={p.lines}
                nos={nos}
                onPoint={(id, v) => { commit(setPoint(plan, i, id, v)); if (v.line) dispatch({ t: 'select', id: v.line }); }}
                onPanelH={(b, h) => commit(setLevel(plan, i, { panels: lv.panels.map(q => { const { h: _h, ...rest } = q; void _h; return q.board === b ? { ...rest, ...(h === undefined ? {} : { h }) } : q; }) }))}
                onScale={scale}
                onDrop={drop}
                onDone={() => setSel(null)}
              />
            )}
            {line && <LineBox l={line} no={nos.get(line.id) ?? ''} r={routes.get(line.id)} plan={plan} loop={!!plan.loops?.includes(line.id)} onLoop={on => commit(setLoop(plan, line.id, on))} onTake={() => {
              const r = routes.get(line.id);
              if (isRoute(r)) commit(plan, { [line.id]: { len: r.len, run: r.run } });
              toastOk('Длина взята с плана');
            }} />}
            <LineList rows={rows} routes={routes} plan={plan} active={active} onPick={pickLine} onAdd={t => { dispatch({ t: 'addLine', type: t }); setTool(null); setSel(null); }} />
            <PlanSettings
              plan={plan}
              lv={lv}
              house={house}
              busy={busy}
              onLevel={v => commit(setLevel(plan, i, v))}
              onWay={floor => { const { way: _w, ...rest } = plan; void _w; commit(floor ? { ...rest, way: 'floor' } : rest); }}
              onAdd={() => setAdding('level')}
              onReplace={() => setAdding('image')}
              onTurn={() => void turn()}
              onDropLevel={dropSheet}
              onDropPlan={dropPlan}
            />
          </aside>
        </div>
      )}
    </Sheet>
  );
}
