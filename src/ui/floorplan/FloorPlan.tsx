import { Suspense, useEffect, useRef, useState } from 'react';
import type { Calc, Line, Project } from '../../core/types';
import type { PlanLevel, PlanPoint, SitePlan } from '../../core/planpoints';
import { CEIL_DEF, ROOM_CORNERS, planDrawn } from '../../core/planpoints';
import { isRoute, blankLevel, planLens, planRoutes, unitMm } from '../../core/floorplan';
import type { LineLen } from '../../core/floorplan';
import type { Target } from '../../core/planedit';
import { MARK_FOR, dropLevel, dropTarget, levelName, moveTarget, ontoBlank, ontoImage, placeLimit, planOf, planStep, putPanel, putPoint, setCal, setLevel, setLineWay, setLoop, lineFull, setPoint, setRiser, setWay, targetAt, turnLevel } from '../../core/planedit';
import type { Rect } from '../../core/roomplan';
import { GAP_NAME, boxOf, canFlat, nameIn, longWall, roomAt, roomGaps, roomsArea, setGap, setRoom } from '../../core/roomplan';
import { canFill, fillPlan } from '../../core/planfill';
import { lacksOf, sizeRect } from '../../core/plansize';
import { applied, doubtsLeft } from '../../core/planread';
import { gearFor, groupsFor } from '../../core/plangroups';
import { guessedHoles, hasDrawings, isBare, roomViews } from '../../core/wallview';
import { MAX_LINES } from '../../core/limits';
import { boardName, boardOf, numbered } from '../../core/boards';
import { nid } from '../../core/ids';
import { fmt, plural } from '../../core/format';
import type { Action } from '../../store/reducer';
import type { PrintMode } from '../WorkSheet';
import { Seg, Sheet } from '../common';
import { Button } from '../kit';
import { IconDown, IconPrint } from '../Icons';
import { useStable } from '../hold';
import { currentToast, dismissToast, toast, toastBad, toastOk } from '../toast';
import type { Tool } from './PlanCanvas';
import { PlanCanvas } from './PlanCanvas';
import { Glyph, MARK_NAME } from './PlanArt';
import { LineBox, LineList, PlanSettings, ScaleBox, SelBox } from './PlanSide';
import { PlanStart } from './PlanStart';
import type { PlanImage } from './planImage';
import { imageFail, keepPlanImage, turnPlanImage } from './planImage';
import { ReadBar, doubtText } from './ReadBar';
import { isFresh, takeFresh } from './freshPlans';
import { usePlanReader } from './usePlanReader';
import type { ReadFloor } from './planReader';
import { usePlanImage } from './usePlanImage';
import { hintText, isManual, isMark, wallHint, wallPlace } from './planText';
import { FloorSizes } from './SizeBox';
import { GapBox, PathBox, RoomBox, RoomList, areaText } from './WallSide';
import { useWalls } from './useWalls';
import { useRoomLabels } from './useRoomLabels';
import type { FillNote } from './FillBox';
import { FillBox } from './FillBox';
import { WallBar, WallBox, WallDraw } from './WallDraw';
import { wallTitle } from './WallArt';
import { groupTags } from '../flat3d/groups';
import { FlatList, FlatView } from '../parts';
import { Show3d } from '../flat3d/Show3d';
import { DEMO_AIM, demoLevel } from './demoPlan';
import '../../styles/floorplan.css';

type Mode = 'walls' | 'points' | 'draw' | 'flat';

const GRIP: Record<Mode, string> = { walls: 'Помещения', points: 'Группы и длины', draw: 'Стена и точки', flat: 'Точки по комнатам' };

const TOOL_NAME: Record<Tool, string> = { sel: 'Выбор', ...MARK_NAME, panel: 'Щиток', riser: 'Стояк', scale: 'Масштаб', room: 'Помещение', path: 'По углам', door: GAP_NAME.door, win: GAP_NAME.win };
const TOOL_SHORT: Partial<Record<Tool, string>> = { w: 'Выкл.', l: 'Свет', o: 'Вывод', room: 'Комната', path: 'Углы' };
const WALL_TOOLS: readonly Tool[] = ['sel', 'room', 'path', 'door', 'win', 'scale'];
const NO_LEVEL: PlanLevel = { id: '', name: '', ratio: 1, ceil: 0, panels: [], pts: [], boxes: [] };

const CAL_MIN = 5;
const LINE_FULL = 'У группы уже 60 точек, это предел. Разделите группу';

const around = (rooms: { at: number[] }[]): Rect | undefined => (rooms.length ? boxOf(rooms.flatMap(r => r.at)) : undefined);

export function FloorPlan({ open, onClose, p, a, sel: active, base, dispatch, onPrint }: {
  open: boolean;
  onClose: () => void;
  p: Project;
  a: Calc;
  sel: string | null;
  base?: boolean;
  dispatch: (x: Action) => void;
  onPrint: (m: PrintMode) => void;
}) {
  const plan = p.plan;
  const house = p.cfg.obj === 'house';
  const [at, setAt] = useState(0);
  const [mode, setMode] = useState<Mode>(base ? 'walls' : 'points');
  const [demo, setDemo] = useState('');
  const [tool, setTool] = useState<Tool | null>(null);
  const [sel, setSel] = useState<Target | null>(null);
  const [draft, setDraft] = useState<number[]>([]);
  const [path, setPath] = useState<number[]>([]);
  const [bent, setBent] = useState('');
  const [all, setAll] = useState(true);
  const [adding, setAdding] = useState<'level' | 'image' | null>(null);
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState(false);
  const [look, setLook] = useState<{ room: string; no: number }>({ room: '', no: 0 });
  const [note, setNote] = useState<(FillNote & { lv: string }) | null>(null);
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
  const walls = mode === 'walls';
  const draw = mode === 'draw';
  const flat = mode === 'flat';
  const solid = flat && !!plan && canFlat(lv);
  const views = draw && plan ? roomViews(plan, i, p.lines) : null;
  const face = views?.rooms.find(r => r.id === look.room) ?? views?.rooms.find(r => r.walls.some(w => !isBare(w))) ?? views?.rooms[0];
  const wall = face?.walls.find(w => w.no === look.no) ?? face?.walls.find(w => !isBare(w)) ?? face?.walls[0];
  const faceRoom = face && lv.rooms?.find(r => r.id === face.id);
  const auto: Tool = walls ? (step === 'scale' ? 'scale' : 'room') : step !== 'points' ? step : !line || feedDone ? 'sel' : line.feed ? 'panel' : MARK_FOR[line.type];
  const cur: Tool = tool ?? auto;

  const offer = useRef(0);
  const commit = useStable((next: SitePlan | undefined, more?: Record<string, LineLen>, add: Line[] = []) => {
    if (offer.current) dismissToast(offer.current);
    offer.current = 0;
    dispatch({ t: 'sitePlan', plan: next, lens: { ...planLens(p.plan, next, [...p.lines, ...add]), ...more }, ...(add.length ? { add } : {}) });
  });
  const tell = useStable((text: string, then?: () => void, drop?: Line[]) => {
    const was = { project: p.id, plan: p.plan, lines: p.lines, ...(drop ? { drop } : {}) };
    toast(text, { label: 'Вернуть', run: () => { dispatch({ t: 'planBack', ...was }); then?.(); } });
    offer.current = currentToast()?.id ?? 0;
  });
  const resync = useStable(() => {
    if (!p.plan) return;
    const lens = planLens(p.plan, p.plan, p.lines);
    if (Object.keys(lens).length) dispatch({ t: 'sitePlan', plan: p.plan, lens });
  });
  const key = p.lines.map(l => l.id + l.type + (l.board ?? '') + (l.lenTyp ? 't' : '')).join('|');
  useEffect(() => { if (open) resync(); }, [open, key, resync]);

  const roomId = sel?.k === 'room' || sel?.k === 'corner' ? sel.id : '';
  const room = lv.rooms?.find(r => r.id === roomId);
  const gap = sel?.k === 'gap' ? lv.gaps?.find(g => g.id === sel.id) : undefined;
  const labels = useRoomLabels({ open, plan, lv, image: !!pic.url, commit, tell, put: next => dispatch({ t: 'sitePlan', plan: next, lens: planLens(plan, next, p.lines) }) });
  const toTop = useStable(() => { side.current?.scrollTo({ top: 0 }); });
  const wl = useWalls({ on: open && walls, plan, i, image: !!pic.url, room: room?.id ?? '', commit, tell, onSel: t => { setSel(t); toTop(); }, onScale: () => choose('scale'), onRead: labels.read });
  const [near, setNear] = useState<Rect>();
  const putRead = useStable((id: string, got: ReadFloor, img: string | undefined): boolean => {
    const k = plan?.levels.findIndex(q => q.id === id) ?? -1;
    if (!plan || k < 0 || plan.levels[k].rooms) return false;
    const next = applied(plan.levels[k], got, img);
    commit(setLevel(plan, k, next));
    if (k !== i) return true;
    setMode('walls');
    setTool('sel');
    setSel(null);
    setPath([]);
    setNear(around(next.rooms ?? []));
    const far = unitMm(next) ? null : longWall(next);
    setDraft(far ?? []);
    if (far) toTop();
    const doors = got.gaps.filter(g => g.k === 'door').length;
    const wins = got.gaps.length - doors;
    tell('Найдено: ' + got.rooms.length + ' ' + plural(got.rooms.length, ['помещение', 'помещения', 'помещений']) + ', ' + doors + ' ' + plural(doors, ['дверь', 'двери', 'дверей']) + ', ' + wins + ' ' + plural(wins, ['окно', 'окна', 'окон']), () => setDraft([]));
    return true;
  });
  const reader = usePlanReader(lv, async (id, got: ReadFloor) => {
    const img = got.image ? await keepPlanImage(got.image) : undefined;
    return putRead(id, got, img);
  });
  const doubts = reader.note?.st === 'done' && lv.rooms ? doubtsLeft(reader.note.got, lv) : undefined;
  const atDoubt = doubts && (sel?.k === 'room' || sel?.k === 'gap') && doubts[sel.id] ? sel.id : '';
  const nextDoubt = (after: string) => {
    const ids = Object.keys(doubts ?? {});
    const id = ids[(ids.indexOf(after) + 1) % Math.max(1, ids.length)];
    if (!id || id === after) {
      setSel(null);
      return;
    }
    setMode('walls');
    setTool('sel');
    const at = lv.rooms?.find(r => r.id === id);
    const g = lv.gaps?.find(q => q.id === id);
    setSel(at ? { k: 'room', id } : { k: 'gap', id });
    setNear(at ? around([at]) : g && [g.x - g.w * 3, g.y - g.w * 3, g.x + g.w * 3, g.y + g.w * 3]);
    toTop();
  };
  const switchMode = (m: Mode) => {
    const spot = m === 'draw' && plan && sel?.k === 'pt' ? roomViews(plan, i, p.lines).rooms.flatMap(r => r.walls.map(w => ({ r, w }))).find(x => x.w.marks.some(k => k.id === sel.id)) : undefined;
    if (spot) setLook({ room: spot.r.id, no: spot.w.no });
    setMode(m);
    setUp(false);
    setTool(null);
    setSel(spot ? sel : null);
    setDraft([]);
    setPath([]);
    wl.setJoining(false);
  };
  const readFresh = useStable(() => {
    if (!plan || !isFresh(lv.img) || !reader.can) return;
    const file = takeFresh(lv.img);
    if (lv.rooms) return;
    switchMode('walls');
    reader.start(lv, file);
  });
  useEffect(() => { if (open) readFresh(); }, [open, lv.img, readFresh]);

  const side = useRef<HTMLElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const show = (t: Target | null) => {
    setSel(t);
    setUp(!!t);
    toTop();
  };
  useEffect(() => { side.current?.scrollTo({ top: 0 }); }, [mode]);

  const dropCorner = (t: Extract<Target, { k: 'corner' }>) => {
    if (!plan) return;
    const next = dropTarget(plan, i, t);
    const less = next.levels[i].rooms?.find(r => r.id === t.id)?.at.length;
    if (less === room?.at.length) {
      toastBad('Этот угол нельзя убрать: стены пересекутся или помещение исчезнет');
      return;
    }
    commit(next);
    setSel({ k: 'room', id: t.id });
    main.current?.focus({ preventScroll: true });
    tell('Угол удалён');
  };
  const drop = (t: Target) => {
    if (!plan) return;
    const own = t.k !== 'box' || lv.boxes.some(b => b.line === t.line);
    if (!own || t.k === 'mid' || (t.k === 'corner' && !t.free)) return;
    if (t.k === 'corner') {
      dropCorner(t);
      return;
    }
    commit(dropTarget(plan, i, t));
    setSel(null);
    main.current?.focus({ preventScroll: true });
    if (t.k === 'box') return;
    tell(t.k === 'pt' ? 'Точка удалена' : t.k === 'panel' ? 'Щиток убран с плана' : t.k === 'riser' ? 'Стояк убран' : t.k === 'room' ? 'Помещение удалено' : t.k === 'gap' ? 'Проём удалён' : 'Масштаб убран');
  };
  const choose = (t: Tool) => {
    setTool(t);
    setDraft([]);
    setPath([]);
    setSel(t === 'scale' && lv.cal?.[4] ? { k: 'cal', end: 1 } : null);
  };
  const closePath = () => {
    if (wl.onPath(path)) setPath([]);
  };
  const addPath = (x: number, y: number) => {
    if (path.length >= 6 && x === path[0] && y === path[1]) {
      closePath();
      return;
    }
    if (!unitMm(lv)) {
      wl.onPath([]);
      return;
    }
    if (path.length >= ROOM_CORNERS * 2) {
      toastBad('У помещения может быть до ' + ROOM_CORNERS + ' углов. Замкните контур');
      return;
    }
    if (path.length && Math.hypot(x - path[path.length - 2], y - path[path.length - 1]) < 1) return;
    setSel(null);
    setPath([...path, x, y]);
    if (!path.length) toTop();
  };
  const move = (t: Target, x: number, y: number) => {
    if (!plan) return;
    commit(moveTarget(plan, i, t, x, y));
    if (t.k === 'mid') setSel({ k: 'corner', id: t.id, i: t.i + 1, free: true });
  };
  const tap = (x: number, y: number) => {
    if (!plan) return;
    if (cur === 'sel') {
      const r = walls ? roomAt(lv, x, y) : undefined;
      setSel(r ? { k: 'room', id: r.id } : null);
      return;
    }
    if (cur === 'scale') {
      setSel(null);
      if (draft.length === 2 && Math.hypot(x - draft[0], y - draft[1]) < CAL_MIN) {
        toastBad('Начало и конец отрезка в одном месте. Отметьте второй конец дальше');
        return;
      }
      setDraft(draft.length === 2 ? [...draft, x, y] : [x, y]);
      toTop();
      return;
    }
    if (cur === 'room') {
      wl.onRoom(x, y);
      return;
    }
    if (cur === 'path') {
      addPath(x, y);
      return;
    }
    if (cur === 'door' || cur === 'win') {
      wl.onGap(cur, x, y);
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
      toastBad(full === 'line' ? LINE_FULL : 'На плане этажа уже 200 точек, это предел');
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
  const fill = () => {
    if (!plan) return;
    const f = fillPlan(plan, i, p.lines);
    setNote({ lv: lv.id, miss: f.miss, wet: f.wet, full: f.full });
    if (!f.n) {
      toast(f.miss.length || f.full ? 'Новых точек нет: посмотрите, чего не хватает' : 'Во всех комнатах точки уже стоят');
      return;
    }
    commit(f.plan);
    setSel(null);
    setTool(null);
    setAll(true);
    tell('Поставлено ' + f.n + ' ' + plural(f.n, ['точка', 'точки', 'точек']) + ', помещений: ' + f.rooms, () => setNote(null));
  };
  const groups = groupTags(a);
  const flatSel = sel?.k === 'pt' ? sel.id : sel?.k === 'panel' ? 'panel:' + sel.board : sel?.k === 'box' ? 'box:' + sel.line : '';
  const pickFlat = (id: string) => setSel(!id ? null : id.startsWith('panel:') ? { k: 'panel', board: id.slice(6) } : id.startsWith('box:') ? { k: 'box', line: id.slice(4) } : { k: 'pt', id });
  const editFlat = () => {
    const at3 = sel;
    switchMode('points');
    setTool('sel');
    setSel(at3);
    const id = at3?.k === 'pt' ? lv.pts.find(q => q.id === at3.id)?.line : '';
    if (id && id !== active) dispatch({ t: 'select', id });
  };
  const here: SitePlan | null = plan ? { ...plan, levels: [lv] } : null;
  const none = !p.lines.some(l => !l.feed);
  const canPut = canFill(lv);
  const lacks = none || !!(note?.lv === lv.id && note.miss.some(m => m.what === 'light' || m.what === 'socket'));
  const gear = here && !walls && !draw && canPut && lacks ? gearFor(here, p.lines) : [];
  const make = (picked: string[]) => {
    if (!plan || !here) return;
    const add = groupsFor(here, p.lines, fillPlan(here, 0, p.lines).miss, picked, house);
    if (!add.length) {
      fill();
      return;
    }
    if (p.lines.length + add.length > MAX_LINES) {
      toastBad('В проекте может быть до ' + MAX_LINES + ' групп. Нужно ещё ' + add.length + ', места не хватает');
      return;
    }
    const f = fillPlan(plan, i, [...p.lines, ...add]);
    const was = note;
    commit(f.plan, undefined, add);
    setNote({ lv: lv.id, miss: f.miss, wet: f.wet, full: f.full });
    setSel(null);
    setTool(null);
    setAll(true);
    tell(plural(add.length, ['Добавлена ', 'Добавлено ', 'Добавлено ']) + add.length + ' ' + plural(add.length, ['группа', 'группы', 'групп']) + plural(f.n, [', поставлена ', ', поставлено ', ', поставлено ']) + f.n + ' ' + plural(f.n, ['точка', 'точки', 'точек']), () => setNote(was), add);
  };
  const takeAll = () => {
    if (!plan) return;
    const own = p.lines.flatMap((l): [string, LineLen][] => {
      const r = routes.get(l.id);
      return isManual(l, r) && isRoute(r) ? [[l.id, { len: r.len, run: r.run }]] : [];
    });
    commit(plan, Object.fromEntries(own));
    tell('Длины взяты с плана: ' + own.length + ' ' + plural(own.length, ['группа', 'группы', 'групп']));
  };
  const go = (n: number) => {
    setAt(n);
    setSel(null);
    setDraft([]);
    setPath([]);
    setTool(null);
  };
  const addSheet = (next: PlanLevel) => {
    commit(planOf(plan, next));
    setAt(plan ? plan.levels.length : 0);
    setAdding(null);
    setSel(null);
    setDraft([]);
    setPath([]);
    setTool(null);
  };
  const onImage = (x: PlanImage, file: File) => {
    if (adding === 'image' && plan) {
      const same = Math.abs(x.ratio / lv.ratio - 1) < 0.002;
      const next = { ...ontoImage(lv, x.ratio), img: x.img };
      commit(setLevel(plan, i, next));
      setAdding(null);
      if (!next.rooms) {
        if (reader.can) setMode('walls');
        reader.start(next, file);
      }
      if (pic.lost && same) toastOk('Снимок вернулся на место');
      else tell('Снимок заменён. Проверьте масштаб, стены и точки');
      return;
    }
    const next: PlanLevel = { id: nid(), name: levelName(plan, house), ...x, ceil: plan?.levels[0].ceil ?? CEIL_DEF, panels: [], pts: [], boxes: [] };
    addSheet(next);
    if (reader.can) setMode('walls');
    reader.start(next, file);
  };
  const openDemo = async () => {
    const id = nid();
    setBusy(true);
    try {
      addSheet(await demoLevel(id, levelName(plan, house)));
      setDemo(id);
    } catch (e) {
      toastBad(imageFail(e));
    }
    setBusy(false);
  };
  const applyTurn = useStable((id: string, img: PlanImage | null) => {
    if (!plan || !lv || lv.id !== id) return;
    const next = turnLevel(lv);
    commit(setLevel(plan, i, img ? { ...next, img: img.img } : next));
    setSel(null);
    setDraft([]);
    setPath([]);
  });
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
    applyTurn(lv.id, img);
  };
  const dropPlan = () => {
    commit(undefined);
    setSel(null);
    setTool(null);
    setAt(0);
    tell('План удалён. Длины остались типовыми');
  };
  const dropSheet = () => {
    if (!plan) return;
    commit(dropLevel(plan, i));
    go(Math.max(0, i - 1));
    tell('Удалено: ' + lv.name, () => go(i));
  };

  const panelName = board ? 'щиток «' + boardName(p.lines.find(l => l.id === board) ?? { name: '' }) + '»' : 'главный щиток';
  const tools: Tool[] = ['sel', 's', 'w', 'l', 'o', 'panel', ...(plan && (plan.levels.length > 1 || lv.riser) ? ['riser' as Tool] : []), 'scale'];
  const zones = [...new Set(p.lines.map(l => l.zone?.trim() ?? '').filter(Boolean))];
  const byPlan = p.lines.filter(l => l.byPlan).length;
  const starting = !plan || adding !== null;
  const footer = starting ? undefined : (
    <>
      {walls || draw || flat
        ? <span className="foot-st" role="status">Помещений: <b>{lv.rooms?.length ?? 0}</b>{lv.rooms && unitMm(lv) > 0 ? ', площадь ' + areaText(roomsArea(lv)) : ''}</span>
        : <span className="foot-st" role="status">Длины по плану: <b>{byPlan}</b> из {p.lines.length} {plural(p.lines.length, ['группы', 'групп', 'групп'])}</span>}
      {base ? null : draw
        ? <Button disabled={!hasDrawings(plan, p.lines)} onClick={() => onPrint('walls')}><IconPrint />Печать чертежей</Button>
        : <Button disabled={!planDrawn(plan)} onClick={() => onPrint('plan')}><IconPrint />Напечатать план</Button>}
      <Button variant="primary" onClick={onClose}>Готово</Button>
    </>
  );
  const bar = plan && !adding && plan.levels.length > 1 ? (
    <div className="fp-floors" role="group" aria-label="Этажи">
      {plan.levels.map((q, k) => <button key={q.id} type="button" className="chip" aria-pressed={k === i} onClick={() => go(k)}>{q.name}</button>)}
    </div>
  ) : undefined;
  return (
    <Sheet open={open} onClose={onClose} title={house ? 'План дома' : 'План квартиры'} name="floor-plan" sub={p.name || 'Без названия'} bar={bar} footer={footer} tip={base ? 'Обведите хотя бы ту комнату, где работаете. Точки и щиток поставите на следующем шаге.' : 'Обведите комнаты в «Стенах», затем поставьте на план щиток, розетки, выключатели и светильники. Трассы пройдут параллельно стенам, длины линий, отводы и коробки посчитаются по масштабу и сразу попадут в расчёт и смету.'}>
      {!plan || adding ? (
        <PlanStart key={adding ?? 'new'} house={house} more={adding === 'level'} onImage={onImage} onBlank={(w, h) => {
          if (adding === 'image' && plan) {
            const next = ontoBlank(lv, w, h);
            if (!next.lv) {
              toastBad('План не помещается на лист. Нужен лист не меньше ' + (next.need ?? []).map(v => fmt(v, 1)).join(' × ') + ' м');
              return;
            }
            const sheet = next.lv;
            commit({ ...plan, levels: plan.levels.map((q, k) => (k === i ? sheet : q)) });
            setAdding(null);
            if (lv.img) tell('Снимок убран, план перенесён на чистый лист');
          } else addSheet(blankLevel(nid(), levelName(plan, house), w, h));
        }} onDemo={adding || base ? undefined : () => void openDemo()} onCancel={adding ? () => setAdding(null) : undefined} />
      ) : (
        <div className={'fp' + (solid ? ' solid' : '') + (up || draft.length === 4 ? ' up' : '')}>
          <div className="fp-main" ref={main} tabIndex={-1}>
            <div className="fp-bar">
              {!base && <div className="fp-mode"><Seg<Mode> name="fp-mode" label="Что на плане" value={mode} items={[['walls', 'Стены'], ['points', 'Точки'], ['draw', 'Чертежи'], ['flat', '3D']]} onChange={switchMode} /></div>}
              <p className="fp-hint" role="status">{flat ? 'Точки, кабель и штробы стоят там же, где на плане' : draw ? (wall ? 'Нажмите на точку, чтобы изменить высоту' : 'Чертежи строятся по комнатам и точкам на плане') : reader.busy ? 'Стены, двери и окна ищутся по снимку. Потом их можно поправить' : wl.busy ? 'Ищем стены на снимке…' : walls && cur !== 'scale' ? wallHint(cur, !!pic.url, !!lv.rooms, wl.joining ? room?.name || 'помещению' : '', path.length / 2) : hintText(cur, draft.length / 2, line && !line.feed ? nos.get(line.id) ?? '' : '', panelName)}</p>
              {flat ? null : draw ? <WallBar rooms={views?.rooms ?? []} room={face} wall={wall} onRoom={id => { setLook({ room: id, no: 0 }); setSel(null); toTop(); }} onWall={no => { if (face) setLook({ room: face.id, no }); setSel(null); toTop(); }} /> : <div className="fp-tools" role="radiogroup" aria-label={walls ? 'Что обвести на плане' : 'Что поставить на план'}>
              {(walls ? WALL_TOOLS : tools).map(t => (
                <label key={t} className="fp-tool" data-tip={TOOL_NAME[t]}>
                  <input type="radio" name="fp-tool" aria-label={TOOL_NAME[t]} checked={cur === t} onChange={() => choose(t)} />
                  <Glyph k={t} />
                  <span>{TOOL_NAME[t]}</span>
                  <small aria-hidden="true">{TOOL_SHORT[t] ?? TOOL_NAME[t]}</small>
                </label>
              ))}
              </div>}
            </div>
            {pic.lost && (
              <div className="fp-lost">
                <span>Снимок плана остался на другом устройстве. Точки и длины на месте.</span>
                <Button size="sm" variant="tonal" onClick={() => setAdding('image')}>Приложить снимок</Button>
              </div>
            )}
            {reader.note && (reader.note.st !== 'done' || doubts) && <ReadBar
              note={reader.note}
              left={Object.keys(doubts ?? {}).length}
              at={atDoubt}
              why={atDoubt && doubts ? doubtText(doubts[atDoubt], lv.gaps?.find(g => g.id === atDoubt)?.k) : ''}
              onStop={reader.stop}
              onAgain={() => reader.start(lv)}
              onImage={() => setAdding('image')}
              onNext={() => nextDoubt(atDoubt)}
              onOk={() => { reader.settle(atDoubt); nextDoubt(atDoubt); }}
              onClear={() => { reader.clear(); if (reader.note?.st === 'bad') { setMode('walls'); setTool(null); } }}
            />}
            {!pic.lost && !reader.busy && wl.tilt !== 0 && (
              <div className="fp-lost">
                <span>Снимок наклонён на {fmt(Math.abs(wl.tilt), 1)}°. На ровном стены находятся точнее.</span>
                <Button size="sm" variant="tonal" disabled={wl.busy} onClick={wl.straighten}>Выровнять снимок</Button>
              </div>
            )}
            {draw && (wall && face ? <WallDraw v={wall} title={(face.name || 'Без названия') + '. ' + wallTitle(wall)} lines={p.lines} nos={nos} sel={sel} onSel={show} /> : (
              <div className="pl-stage wd-empty">
                <p>{!unitMm(lv) ? 'Задайте масштаб плана, чтобы на чертежах были размеры.' : 'Обведите комнаты, и здесь появится чертёж каждой стены: высоты точек, расстояния от углов и штробы.'}</p>
                <Button variant="tonal" onClick={() => switchMode('walls')}>Открыть «Стены»</Button>
              </div>
            ))}
            {flat && (solid
              ? <Suspense fallback={<div className="v3" />}><FlatView plan={plan} i={i} lines={p.lines} groups={groups} sel={flatSel} onSel={pickFlat} bare={p.cfg.method === 'open'} onLevel={v => commit(setLevel(plan, i, v))} act={{ label: 'Изменить', run: editFlat }} spare={<Button variant="tonal" onClick={() => switchMode('draw')}>Открыть «Чертежи»</Button>} /></Suspense>
              : (
                <div className="pl-stage wd-empty">
                  <p>{!unitMm(lv) ? 'Задайте масштаб плана, чтобы построить комнаты в 3D.' : 'Обведите комнаты, и по ним можно будет пройти: точки, кабель и штробы встанут на свои места.'}</p>
                  <Button variant="tonal" onClick={() => switchMode('walls')}>Открыть «Стены»</Button>
                </div>
              ))}
            {!draw && !flat && <PlanCanvas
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
              path={path}
              bent={!!room && bent === room.id}
              walls={walls}
              doubts={doubts}
              near={near}
              aim={walls && cur === 'room' && demo === lv.id && !lv.rooms ? DEMO_AIM : undefined}
              onRect={wl.onRect}
              place={cur === 'sel' ? '' : cur === 'room' || cur === 'path' || cur === 'door' || cur === 'win' ? wallPlace(cur, !!pic.url) : isMark(cur) ? 'Поставить точку в центре' : 'Отметить в центре'}
              onTap={tap}
              onSel={t => { const mid = t?.k === 'mid' ? targetAt(lv, t) : null; if (t && mid) { move(t, ...mid); return; } show(t); if (t?.k === 'pt') { const id = lv.pts.find(q => q.id === t.id)?.line; if (id && id !== active) dispatch({ t: 'select', id }); } }}
              onMove={move}
              onDrop={drop}
            />}
            {mode === 'points' && <label className="fp-all"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /><span>Трассы всех групп</span></label>}
          </div>
          <aside className="fp-side" ref={side} aria-label="Настройки плана и группы">
            <button type="button" className="fp-grip" aria-expanded={up} onClick={() => setUp(!up)}><IconDown />{up ? 'Свернуть' : room ? 'Размеры помещения' : GRIP[mode]}</button>
            {draft.length === 4 && <ScaleBox wall={cur !== 'scale'} onScale={scale} onCancel={() => { setDraft([]); setTool('scale'); }} />}
            {path.length > 0 && <PathBox n={path.length / 2} onClose={closePath} onBack={() => setPath(path.slice(0, -2))} onCancel={() => setPath([])} />}
            {walls && room && (
              <RoomBox
                key={room.id}
                r={room}
                lv={lv}
                zones={zones}
                label={pic.url ? labels.of(room.id) : undefined}
                joining={wl.joining}
                onName={name => commit(setLevel(plan, i, setRoom(lv, room.id, { name })))}
                onTake={name => commit(setLevel(plan, i, setRoom(lv, room.id, { name: nameIn(plan, name, room.id) })))}
                onSize={(w, h, from) => commit(setLevel(plan, i, sizeRect(lv, room.id, w, h, from)))}
                onLevel={v => commit(setLevel(plan, i, v))}
                onJoin={() => { wl.setJoining(!wl.joining); setTool('room'); }}
                bent={bent === room.id}
                corner={sel?.k === 'corner' && !!sel.free}
                onBent={() => { setBent(bent === room.id ? '' : room.id); setSel({ k: 'room', id: room.id }); wl.setJoining(false); }}
                onCorner={() => { if (sel?.k === 'corner') drop(sel); }}
                onDrop={() => drop({ k: 'room', id: room.id })}
                onDone={() => { wl.setJoining(false); setSel(null); }}
              />
            )}
            {walls && gap && <GapBox key={gap.id} g={gap} lv={lv} onSet={v => commit(setLevel(plan, i, setGap(lv, gap.id, v)))} onDrop={() => drop({ k: 'gap', id: gap.id })} onDone={() => setSel(null)} />}
            {sel && !flat && draft.length < 4 && (!walls || sel.k === 'cal') && (
              <SelBox
                key={sel.k === 'pt' ? sel.id : sel.k + ('board' in sel ? sel.board : '')}
                sel={sel}
                lv={lv}
                lines={p.lines}
                nos={nos}
                onPoint={(id, v) => {
                  if (lineFull(plan, i, id, v.line)) {
                    toastBad(LINE_FULL);
                    return;
                  }
                  commit(setPoint(plan, i, id, v));
                  if (v.line) dispatch({ t: 'select', id: v.line });
                }}
                onPanelH={(b, h) => commit(setLevel(plan, i, { panels: lv.panels.map(q => { const { h: _h, ...rest } = q; void _h; return q.board === b ? { ...rest, ...(h === undefined ? {} : { h }) } : q; }) }))}
                onScale={scale}
                onDrop={drop}
                onDone={() => setSel(null)}
              />
            )}
            {draw && face && wall && <WallBox r={face} v={wall} gaps={faceRoom ? roomGaps(lv, faceRoom) : []} nos={nos} sel={sel} open={p.cfg.method === 'open'} />}
            {draw && !!views?.away.length && (
              <section className="fp-sec" aria-label="Точки не у стены">
                <h3>Не у стены <span className="sec-n">{views.away.length}</span></h3>
                <p className="fp-note">Этих точек нет на чертежах. Если они должны быть на стене, пододвиньте их к ней на плане.</p>
                <ul className="fp-lack">{views.away.map(q => <li key={q.id}>{nos.get(q.line)} {q.t?.trim() || (MARK_NAME[q.k])}</li>)}</ul>
              </section>
            )}
            {draw && wall && <p className="fp-note wd-foot">Расстояния сняты с плана, высоты стандартные или вписанные вами. Сверьте их по месту до штробления.{guessedHoles([wall]) ? ' Высота дверей и окон типовая: свою впишите в «Стенах».' : ''}</p>}
            {solid && <Suspense fallback={null}><FlatList plan={plan} i={i} lines={p.lines} groups={groups} sel={flatSel} onSel={pickFlat} /></Suspense>}
            {solid && <section className="fp-sec" aria-label="Настройки 3D">
              <Show3d p={p} dispatch={dispatch} />
              {lacksOf(lv).length > 0 && (
                <div className="fp-need">
                  <p className="fp-note">Часть размеров взята по масштабу или типовая. Точные впишите в «Стенах».</p>
                  <Button size="sm" variant="tonal" onClick={() => switchMode('walls')}>Уточнить размеры: {lacksOf(lv).length}</Button>
                </div>
              )}
            </section>}
            {walls && !room && !gap && draft.length < 4 && !path.length && !!lv.rooms?.length && unitMm(lv) > 0 && <FloorSizes lv={lv} onLevel={v => commit(setLevel(plan, i, v))} onPick={t => { setSel(t); setTool('sel'); toTop(); }} />}
            {walls && !lv.rooms && !!pic.url && reader.can && demo !== lv.id && !reader.busy && <section className="fp-sec" aria-label="Поиск стен">
              <p className="fp-note">Стены, двери и окна найдутся по снимку сами, на этом устройстве. Останется проверить и поправить.</p>
              <div className="fp-acts"><Button size="sm" variant="tonal" onClick={() => reader.start(lv)}>Найти все стены</Button></div>
            </section>}
            {walls && <RoomList lv={lv} on={roomId} labels={labels} onPick={id => { setSel({ k: 'room', id }); toTop(); }} />}
            {mode === 'points' && !sel && draft.length < 4 && <FillBox note={note?.lv === lv.id ? note : null} rooms={!!lv.rooms?.length} ready={canPut} none={none} gear={gear} onFill={fill} onMake={make} onWalls={() => switchMode('walls')} />}
            {mode === 'points' && line && <LineBox l={line} no={nos.get(line.id) ?? ''} r={routes.get(line.id)} plan={plan} loop={!!plan.loops?.includes(line.id)} onLoop={on => commit(setLoop(plan, line.id, on))} onWay={way => commit(setLineWay(plan, line.id, way))} onWalls={() => switchMode('walls')} onTake={() => {
              const r = routes.get(line.id);
              if (isRoute(r)) commit(plan, { [line.id]: { len: r.len, run: r.run } });
              toastOk('Длина взята с плана');
            }} />}
            {mode === 'points' && <LineList rows={rows} routes={routes} plan={plan} active={active} onPick={pickLine} onTake={takeAll} onAdd={t => { dispatch({ t: 'addLine', type: t }); setTool(null); setSel(null); }} />}
            <PlanSettings
              plan={plan}
              lv={lv}
              house={house}
              busy={busy}
              ceil={!walls || !lv.rooms?.length || !unitMm(lv)}
              onLevel={v => commit(setLevel(plan, i, v))}
              onWay={way => commit(setWay(plan, way))}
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
