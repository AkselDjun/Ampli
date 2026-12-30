import { flushSync } from 'react-dom';
import { Suspense, useCallback, useDeferredValue, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { allRows, boardName, panelView } from '../core/boards';
import { calcAll } from '../core/calc';
import type { AddKind } from '../core/gensock';
import { GEN_NAME } from '../core/gensock';
import { blank, sample } from '../core/templates';
import { cur, init, reducer, withoutTraining } from '../store/reducer';
import { TYPES } from '../core/norms';
import { HoverTips, Toaster } from './common';
import { toast, toastBad, toastOk, toastUndo } from './toast';
import { EXTRA_MAX, ORDER_MAX } from '../core/changes';
import { MAX_APPS, MAX_LINES, MAX_PROJECTS, MAX_ROOMS } from '../core/limits';
import type { FullKind } from '../store/reducer';
import { loadBoot } from '../store/storage';
import { LIB_KEY, libReducer, loadLib, saveLib } from '../store/lib';
import { LibContext } from '../store/LibContext';
import { useBackClose } from './back';
import { CHANGELOG_URL, updateNote, updatedFrom } from './release';
import { APP_VERSION } from '../core/version';
import { GroupList } from './GroupList';
import { SheetNavContext } from './sheetnav';
import { AskView, CallSheet, CompareSheet, Editor, FloorPlan, GridCard, EstimateView, LiveView, FloorCard, LibSheet, FeedCard, NetCard, OldCard, OwnerView, PassView, PartHome, PlanSheet, NewProjectSheet, PrintDoc, ProjectsSheet, Onboarding, EstimateSheet, PanelSheet, PanelPane, RoomsSheet, ShopSheet, ProblemSheet, ObjectDrawer, Summary, ProjectStrip, TodoBox, TodoSheet, WeakCard, QuoteSheet, NormSheet, WorkSheet, ApprovalSheet, NudgeSheet, TeamSheet, JoinSheet, preloadParts } from './parts';
import { CockpitSkeleton, EditorSkeleton, SideSkeleton, PageSkeleton } from './Skeleton';
import type { Approval, OrderReply } from '../core/deal';
import type { MeasFocus } from './PanelSheet';
import { TIER_TITLE } from '../core/deal';
import type { Project } from '../core/types';
import { Hold, useStable } from './hold';
import { oldStarted, oldVerdict } from '../core/oldwire';
import { progress } from '../core/checklist';
import { IncomingSheet } from './IncomingSheet';
import { LockedLinkSheet } from './LockedLinkSheet';
import { HOUSE_SAMPLE_NAME, newProject, uniqName } from '../core/project';
import { SENT_STAGE, STAGES, deliveredAt, stageOf } from '../core/stage';
import type { StageAct } from '../core/stage';
import { snapshot } from '../core/sent';
import { ACCEPT_STAGE, WORK_STAGE, actsForStage, actsOf, ruDate } from '../core/acts';
import type { FixAct } from '../core/fixes';
import type { CheckFix } from '../core/checks';
import { markOnboardingDone, onboardingPending } from '../features/onboarding/storage';
import { APP_SHEET, APP_VIEW } from '../app/types';
import type { AppSheet, AppView, NavActions } from '../app/types';
import { AppHeader } from '../app/AppHeader';
import { AppTabs } from '../app/AppTabs';
import { PartTabs } from '../app/PartTabs';
import { expandProject } from './part/expand';
import type { PartTab } from './part/PartHome';

import { saveProjectFile } from './projectFile';
import { removedLine } from '../store/removed';
import { readLocation } from '../app/location';
import { SHEET_TITLE } from '../app/navigation';
import type { NetTab } from './NetCard';
import { useAppLocation } from '../app/useAppLocation';
import { useProjectPersistence } from '../app/useProjectPersistence';
import { useTour } from '../app/useTour';
import { usePrint } from '../app/usePrint';
import { NoticeSlot } from './NoticeSlot';
import { openPlace } from './openPlace';
import type { Place } from '../core/notices';
import { StatsSlot } from './StatsSlot';
import { CloudSlot } from './CloudSlot';
import type { TeamPlace } from './CloudSync';
import { AccountSlot } from './AccountSlot';
import { ACCOUNT_ON } from './account';
import { useAccountDialog } from './accountDialog';
import { jumpTo } from './useScrollHide';
import { BP, mediaMatches, useMedia } from './media';
import { keepFocus } from './keepFocus';

const PART_SHEETS: readonly AppSheet[] = [APP_SHEET.PROJECTS, APP_SHEET.LIBRARY, APP_SHEET.NEW_PROJECT, APP_SHEET.TEAM, APP_SHEET.NORMS, APP_SHEET.QUOTE];

const FULL_TEXT: Record<FullKind, string> = {
  projects: 'Больше ' + MAX_PROJECTS + ' проектов хранить нельзя. Сохраните старые в файл и удалите их',
  lines: 'В проекте не больше ' + MAX_LINES + ' групп. Удалите лишние или создайте второй проект',
  apps: 'Не больше ' + MAX_APPS + ' приборов в одном списке. Одинаковые укажите одной строкой с количеством',
  rooms: 'В проекте не больше ' + MAX_ROOMS + ' помещений',
  orders: 'В проекте не больше ' + ORDER_MAX + ' записанных изменений. Дополнительные работы остались в списке',
  extras: 'Не больше ' + EXTRA_MAX + ' дополнительных работ сразу. Запишите изменения или удалите лишние работы'
};

export function App() {
  const [boot] = useState(loadBoot);
  const [state, dispatch] = useReducer(reducer, boot, init);
  const [lib, libDispatch] = useReducer(libReducer, undefined, loadLib);
  const [view, setView] = useState<AppView>(APP_VIEW.GROUPS);
  const [tourAtStart] = useState(() => boot.source === 'empty' && !readLocation().link && onboardingPending());
  const loc = useAppLocation({ bootSheet: !tourAtStart });
  const { setSheet, pushSheet, openSheet, tabOf, setTab, incoming, shared, owner, join } = loc;
  const pk = state.cur;
  const wide = useMedia(BP.desktop);
  const beside = useMedia(BP.aboveTablet);
  const threeCols = useMedia(BP.wide);
  const scrollPos = useRef(0);
  const p = cur(state);
  const part = p.part ? { ...p, part: p.part } : null;
  const sheet = part && loc.sheet && !PART_SHEETS.includes(loc.sheet) ? null : loc.sheet;
  const [partTab, setPartTab] = useState<PartTab>('work');
  const [partAim, setPartAim] = useState<{ line: string; n: number } | undefined>(undefined);
  const [hubAim, setHubAim] = useState<{ id: string; n: number } | undefined>(undefined);
  const [notices, setNotices] = useState(false);
  const closeNotices = useStable(() => setNotices(false));
  const openNotices = useStable(() => setNotices(true));
  const { lines: pLines, cfg: pCfg, weak: pWeak, floor: pFloor } = p;
  const pAt = deliveredAt(p);
  const a = useMemo(() => calcAll(pLines, pCfg, { weak: pWeak, floor: pFloor, at: pAt }), [pLines, pCfg, pWeak, pFloor, pAt]);
  const dp = useDeferredValue(p);
  const da = useDeferredValue(a);
  const [hot, setHot] = useState<string | null>(null);
  const [problem, setProblem] = useState(false);
  const [todo, setTodo] = useState(false);
  const [nudge, setNudge] = useState<string | null>(null);
  const nudged = nudge ? state.list.find(x => x.id === nudge) : undefined;
  const [drawer, setDrawer] = useState(false);
  const openDrawer = useCallback(() => setDrawer(true), []);
  const closeDrawer = useCallback(() => setDrawer(false), []);
  const checkOpen = (() => { const pr = progress(dp.checks); return pr.total - pr.done; })();
  const oldLabel = oldStarted(p.old) ? oldVerdict(p.old, a).label : '';
  const dOldVerd = useMemo(() => (oldStarted(dp.old) ? oldVerdict(dp.old, da) : undefined), [dp.old, da]);
  const board = state.board ?? '';
  const pv = useMemo(() => panelView(p, a, board), [p, a, board]);
  const dv = useMemo(() => panelView(dp, da, board), [dp, da, board]);
  const selected = p.lines.find(l => l.id === state.sel) || null;
  const idx = selected ? pv.p.lines.findIndex(l => l.id === selected.id) : -1;
  const viewOnly = !!shared || !!owner || !!loc.live || !!loc.pass || !!loc.ask;
  const [replyOf, setReplyOf] = useState<{ id: string; n: number } | null>(null);
  const kept = useMemo(() => withoutTraining(state), [state]);
  const { saveStatus, ready, onSaved } = useProjectPersistence({ boot, state: kept, dispatch, viewOnly });
  const { printing, printModes, doPrint } = usePrint(p);

  useEffect(() => {
    if (state.full) toastBad(FULL_TEXT[state.full.what]);
  }, [state.full]);

  useEffect(() => {
    if (!viewOnly) onSaved(saveLib(lib));
  }, [lib, viewOnly, onSaved]);

  useEffect(() => {
    const other = (e: StorageEvent) => {
      if (e.key === LIB_KEY && e.newValue) libDispatch({ t: 'storedLib', lib: loadLib() });
    };
    window.addEventListener('storage', other);
    return () => window.removeEventListener('storage', other);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => { preloadParts().catch(() => undefined); }, 1500);
    if (updatedFrom()) toast(updateNote(APP_VERSION), { tone: 'ok', label: 'Что нового', run: () => { window.open(CHANGELOG_URL, '_blank', 'noopener,noreferrer'); } });
    return () => window.clearTimeout(t);
  }, []);

  const [viewOf, setViewOf] = useState(state.cur);
  if (viewOf !== state.cur) {
    setViewOf(state.cur);
    setView(APP_VIEW.GROUPS);
    setHot(null);
    setPartTab('work');
    setPartAim(undefined);
    loc.resetTabs(sheet);
  }
  useEffect(() => {
    scrollPos.current = 0;
    window.scrollTo(0, 0);
  }, [state.cur]);

  const acceptIncoming = () => {
    if (incoming) {
      const name = uniqName(state.list.map(x => x.name), incoming.name);
      dispatch({ t: 'importProjects', projects: [{ ...incoming, name }] });
      toastOk('Проект добавлен: ' + name);
    }
    loc.dropIncoming();
  };

  const openReply = useCallback((id: string, n: number, text: string, signed: boolean) => {
    if (loc.openReply(text, signed)) setReplyOf({ id, n });
    else toastBad('Ответ заказчика не читается. Попросите согласовать смету ещё раз');
  }, [loc]);
  const closeReply = () => {
    if (replyOf) dispatch({ t: 'liveGot', ...replyOf });
    setReplyOf(null);
    loc.dropApproval();
  };
  const openAsksOf = useStable((id: string) => {
    if (id !== state.cur) dispatch({ t: 'openProject', id });
    openSheet(APP_SHEET.SHOP, 'ask');
  });
  const openEstimateOf = useStable((id: string) => {
    if (id !== state.cur) dispatch({ t: 'openProject', id });
    openSheet(APP_SHEET.ESTIMATE);
  });

  const [teamAt, setTeamAt] = useState<TeamPlace | null>(null);
  const openTeamAt = useStable((at: TeamPlace | null) => {
    setTeamAt(at);
    openSheet(APP_SHEET.TEAM);
  });
  const openTeamHome = useStable(() => openTeamAt(null));

  const applyApproval = (pr: Project, ap: Approval) => {
    if (pr.id !== state.cur) dispatch({ t: 'openProject', id: pr.id });
    dispatch({ t: 'deal', deal: { tier: ap.tier, drop: ap.drop, total: ap.total, at: ap.at } });
    toastOk('Смета согласована: вариант «' + TIER_TITLE[ap.tier] + '»');
    closeReply();
    setSheet(APP_SHEET.ESTIMATE);
  };
  const applyOrderReply = (pr: Project, r: OrderReply) => {
    if (pr.id !== state.cur) dispatch({ t: 'openProject', id: pr.id });
    dispatch({ t: 'orderOk', n: r.n, at: r.at });
    toastOk('Изменения № ' + r.n + ' согласованы заказчиком');
    closeReply();
    setSheet(APP_SHEET.ESTIMATE);
  };

  const closeSheet = useCallback(() => setSheet(null), [setSheet]);
  const onWorkTab = useCallback((t: string) => setTab(APP_SHEET.WORK, t), [setTab]);
  const onShopTab = useCallback((t: string) => setTab(APP_SHEET.SHOP, t), [setTab]);
  const onPanelTab = useCallback((t: string) => setTab(APP_SHEET.PANEL, t), [setTab]);
  const [measFocus, setMeasFocus] = useState<MeasFocus | undefined>(undefined);
  const openMeas = useStable((f?: MeasFocus['id']) => {
    if (f) setMeasFocus(m => ({ id: f, n: (m?.n ?? 0) + 1 }));
    openSheet(APP_SHEET.PANEL, 'meas');
  });
  const openPanel = useStable(() => setSheet(APP_SHEET.PANEL));
  const goEdit = () => {
    if (mediaMatches(BP.desktop)) return;
    scrollPos.current = window.scrollY;
    setView(APP_VIEW.EDITOR);
    window.scrollTo(0, 0);
  };
  const net = sheet === APP_SHEET.NETWORK;
  const old = sheet === APP_SHEET.OLD_WIRING;
  const weak = sheet === APP_SHEET.WEAK;
  const warm = sheet === APP_SHEET.FLOOR;
  const grid = sheet === APP_SHEET.GRID;
  const card = net || old || weak || warm || grid;
  const [netTab, setNetTab] = useState<NetTab>('in');
  const openCard = (id: AppSheet) => {
    if (!mediaMatches(BP.desktop)) {
      if (!sheet && view === APP_VIEW.GROUPS) scrollPos.current = window.scrollY;
      setView(APP_VIEW.GROUPS);
      window.scrollTo(0, 0);
    }
    setSheet(id);
  };
  const openNet = useStable(() => {
    if (!net) setNetTab('in');
    openCard(APP_SHEET.NETWORK);
  });
  const openOld = useStable(() => openCard(APP_SHEET.OLD_WIRING));
  const netTo = (id: AppSheet) => {
    if (!mediaMatches(BP.desktop)) window.scrollTo(0, 0);
    pushSheet(id);
  };
  const netToOld = useStable(() => netTo(APP_SHEET.OLD_WIRING));
  const netToGrid = useStable(() => netTo(APP_SHEET.GRID));
  const gridToNet = useStable(() => netTo(APP_SHEET.NETWORK));
  const closeCard = useStable(() => {
    setSheet(null);
    const desk = mediaMatches(BP.desktop);
    window.setTimeout(() => {
      if (!desk) jumpTo(scrollPos.current);
      const at = document.activeElement;
      if (desk && at && at !== document.body) return;
      (document.querySelector<HTMLElement>(old ? '.orow' : weak ? '.wrow' : warm ? '.hrow' : '.nrow') ?? document.querySelector<HTMLElement>('.nrow'))?.focus({ preventScroll: true });
    }, 0);
  });
  useBackClose(card, loc.nav.back ?? closeCard);
  const goBack = () => {
    setView(APP_VIEW.GROUPS);
    window.setTimeout(() => jumpTo(scrollPos.current), 0);
  };
  useBackClose(view !== APP_VIEW.GROUPS, goBack);
  const addGroup = useStable((t: AddKind) => {
    if (card) setSheet(null);
    dispatch({ t: 'addLine', type: t });
    goEdit();
    const room = (selected?.zone ?? '').trim();
    toast((board ? pv.name + ', добавлена группа: ' : 'Добавлена группа: ') + (t === 'general' ? GEN_NAME : TYPES[t].label) + (room ? ' · ' + room : ''));
  });
  const addBoard = useStable(() => {
    if (card) setSheet(null);
    dispatch({ t: 'addBoard' });
    goEdit();
    toast('Добавлен подщиток. Назовите его и добавьте группы');
  });
  const openBoard = useStable((id: string) => {
    if (card) setSheet(null);
    dispatch({ t: 'board', id });
  });
  const pick = useStable((id: string) => { if (card) setSheet(null); dispatch({ t: 'select', id }); goEdit(); });
  const selectLine = useStable((id: string) => dispatch({ t: 'select', id }));
  const openGroup = useStable((id: string) => { setSheet(null); dispatch({ t: 'select', id }); goEdit(); });
  const goPlace = useStable((id: string, at: Place) => {
    const to = state.list.find(x => x.id === id);
    if (!to) return;
    openPlace(to, at, {
      project: x => { if (x !== state.cur) flushSync(() => dispatch({ t: 'openProject', id: x })); },
      sheet: openSheet,
      groups: () => { setSheet(null); setView(APP_VIEW.GROUPS); },
      group: openGroup,
      net: openNet,
      old: openOld,
      meas: (line, focus) => { if (line) dispatch({ t: 'select', id: line }); openMeas(focus); },
      date: x => { setHubAim(v => ({ id: x, n: (v?.n ?? 0) + 1 })); setSheet(APP_SHEET.PROJECTS); },
      part: (t, line) => {
        setSheet(null);
        setPartTab(t);
        window.scrollTo(0, 0);
        if (line) setPartAim(v => ({ line, n: (v?.n ?? 0) + 1 }));
      }
    });
  });
  const deleteLine = useStable((id: string) => {
    const was = removedLine(state, id);
    dispatch({ t: 'delLine', id });
    keepFocus('#editor', '.rows .row.sel', '.rows .row');
    if (was) toast(was.line.feed ? 'Подщиток удалён: ' + boardName(was.line) + (p.lines.some(l => l.board === id) ? '. Его группы теперь в главном щитке' : '') : 'Группа удалена: ' + (was.line.name.trim() || 'без названия'), { tone: 'ok', label: 'Вернуть', run: () => { dispatch({ t: 'restoreLine', was }); keepFocus('#editor', '.rows .row.sel', '.rows .row'); toastOk(was.line.feed ? 'Подщиток возвращён' : 'Группа возвращена'); } });
  });
  const stageSeen = useRef({ id: p.id, n: stageOf(p) });
  const onStage = useStable((n: number) => {
    const from = stageOf(p);
    const now = Date.now();
    const was = actsOf(p.acts);
    const next = actsOf(actsForStage(p.acts, from, n, now));
    const dates = [next.start !== was.start ? 'начало работ ' + ruDate(next.start) : '', next.end !== was.end ? 'окончание ' + ruDate(next.end) : ''].filter(Boolean);
    stageSeen.current = { id: p.id, n };
    const sending = n === SENT_STAGE && from < SENT_STAGE;
    dispatch({ t: 'stage', n, at: now, ...(sending ? { sent: snapshot(allRows(a), now, undefined, { c: a.c, work: p.work }) } : {}) });
    if (sending) void import('./sentTotal').then(m => dispatch({ t: 'sentTotal', total: m.sentTotal(p, a, lib) }), () => toastBad('Сумма сметы не запомнилась. Проверьте интернет, верните этап «Расчёт» и отметьте отправку ещё раз'));
    toastOk('Этап: ' + STAGES[n].name + (dates.length ? '. В актах: ' + dates.join(', ') : ''));
  });
  useEffect(() => {
    const n = stageOf(p);
    const seen = stageSeen.current;
    stageSeen.current = { id: p.id, n };
    if (seen.id === p.id && seen.n === WORK_STAGE && n === ACCEPT_STAGE) toastOk('Первый замер внесён: этап «' + STAGES[n].name + '», окончание работ в актах ' + ruDate(actsOf(p.acts).end));
  }, [p]);
  const onStageAct = useStable((x: StageAct) => {
    if (x.sheet === 'group') openGroup(x.group ?? '');
    else if (x.sheet === 'network') openNet();
    else if (x.sheet === 'nudge') setNudge(p.id);
    else openSheet(x.sheet === 'estimate' ? APP_SHEET.ESTIMATE : x.sheet === 'panel' ? APP_SHEET.PANEL : APP_SHEET.WORK, x.tab);
  });
  const fixLine = useStable((id: string, act: FixAct) => {
    if (act.k === 'wet') {
      dispatch({ t: 'lineWet', id, wet: true });
      toastOk('Отмечено как мокрое');
      return;
    }
    if (act.k === 'curve') {
      dispatch({ t: 'lineDev', id, field: 'curve', value: act.curve });
      toastOk('Кривая ' + act.curve + ' поставлена');
      return;
    }
    if (act.k === 'len') dispatch({ t: 'lineField', id, field: 'len', value: act.len });
    else dispatch({ t: 'splitLine', id, mode: act.k });
    toastOk('Исправлено');
  });
  const renumber = useStable(() => { dispatch({ t: 'sortByZone' }); toastOk('Группы перенумерованы по помещениям'); });
  const balance = useStable(() => { dispatch({ t: 'balance' }); toastOk('Фазы выровнены'); });
  const openProj = useStable(() => setSheet(APP_SHEET.PROJECTS));
  const openCall = useStable(() => setSheet(APP_SHEET.CALL));
  const openFloor = useStable(() => openCard(APP_SHEET.FLOOR));
  const openWeak = useStable(() => openCard(APP_SHEET.WEAK));
  const openNorms = useStable(() => setSheet(APP_SHEET.NORMS));
  const openQuote = useStable(() => setSheet(APP_SHEET.QUOTE));
  const openRooms = useStable(() => setSheet(APP_SHEET.ROOMS));
  const [planGas, setPlanGas] = useState(false);
  const openPlan = useStable(() => { setPlanGas(false); setSheet(APP_SHEET.PLAN); });
  const openFloorPlan = useStable(() => setSheet(APP_SHEET.FLOOR_PLAN));
  const [newHouse, setNewHouse] = useState(false);
  const openNewFor = useStable((house: boolean) => { setNewHouse(house); setSheet(APP_SHEET.NEW_PROJECT); });
  const openNew = useStable(() => openNewFor(false));
  const newToPlan = useStable((gas: boolean) => { setPlanGas(gas); setSheet(APP_SHEET.PLAN); });
  const onBlank = useStable(() => {
    dispatch({ t: 'replace', content: blank() });
    toastUndo('Проект очищен', () => dispatch({ t: 'putBack', project: p }));
  });
  const onSample = useStable(() => {
    dispatch({ t: 'replace', content: sample() });
    toastUndo('Загружен пример', () => dispatch({ t: 'putBack', project: p }));
  });
  const onHouseSample = useStable(() => {
    const have = state.list.find(x => x.sample && x.name.startsWith(HOUSE_SAMPLE_NAME));
    if (have) {
      dispatch({ t: 'openProject', id: have.id });
      return;
    }
    void import('../core/houseSample').then(m => {
      dispatch({ t: 'importProjects', projects: [m.houseSample()] });
      toastOk('Открыт пример частного дома');
    }, () => toastBad('Не удалось загрузить пример. Проверьте интернет и попробуйте ещё раз'));
  });
  const openTodo = useStable(() => setTodo(true));
  const closeTodo = useCallback(() => setTodo(false), []);
  const onCheckFix = useStable((f: CheckFix) => (f === 'net' ? openNet() : dispatch({ t: 'cfg', field: 'supply', value: f === 'phase3' ? 3 : 1 })));
  const onTrainOff = useStable(() => dispatch({ t: 'trainOff' }));
  const tour = useTour({
    atStart: tourAtStart,
    quiet: !!incoming || !!loc.locked || !!join || viewOnly,
    sheet,
    tab: sheet ? loc.tabOf(sheet as AppSheet) : undefined,
    nav: loc.nav,
    setSheet,
    openSheet,
    setView,
    onNew: openNewFor,
    onTrainOff
  });
  const onTrain = useStable(() => dispatch({ t: 'trainOn', project: newProject(sample(), 'Учебный пример') }));
  const switchProject = useStable((id: string) => {
    if (id === state.cur) return;
    setSheet(null);
    dispatch({ t: 'openProject', id });
  });
  const house = p.cfg.obj === 'house';
  const nav: NavActions = useMemo(() => ({
    project: switchProject,
    newProject: openNew,
    projects: openProj,
    network: openNet,
    problem: () => setProblem(true),
    library: () => setSheet(APP_SHEET.LIBRARY),
    notices: openNotices,
    tour: tour.startTour,
    whatsNew: tour.fresh ? tour.openFresh : undefined,
    plan: openPlan,
    floorPlan: openFloorPlan,
    team: ACCOUNT_ON ? openTeamHome : undefined,
    house,
    oldWiring: openOld,
    call: openCall,
    quote: openQuote,
    norms: openNorms
  }), [switchProject, openProj, openNet, setSheet, tour.startTour, tour.fresh, tour.openFresh, openPlan, openFloorPlan, house, openNew, openOld, openCall, openQuote, openNorms, openTeamHome, openNotices]);
  const { sheetNav } = tour;
  const signing = useAccountDialog() !== null;
  const tourOpen = tour.tourOpen && !(tour.first && signing);
  const onEntered = useStable(() => {
    if (!tour.tourOpen || !tour.first) return;
    markOnboardingDone();
    tour.closeTour();
  });
  const tab = (v: AppView) => {
    setView(v);
    window.scrollTo(0, 0);
  };

  const strip = wide && view === APP_VIEW.GROUPS && p.lines.length > 0;

  if (shared) {
    return (
      <Suspense fallback={<PageSkeleton whole />}>
        <EstimateView
          data={shared}
          onClose={loc.closeShared}
        />
      </Suspense>
    );
  }

  if (loc.live) {
    const { live } = loc;
    return (
      <Suspense fallback={<PageSkeleton whole />}>
        <LiveView key={live.id} live={live} own={state.list.some(x => x.live?.id === live.id)} onClose={loc.closeLive} />
      </Suspense>
    );
  }

  if (loc.pass) {
    const { pass } = loc;
    return (
      <Suspense fallback={<PageSkeleton whole />}>
        <PassView key={pass.id} pass={pass} own={state.list.some(x => x.pass?.id === pass.id)} onClose={loc.closePass} />
      </Suspense>
    );
  }

  if (loc.ask) {
    const { ask } = loc;
    return (
      <Suspense fallback={<PageSkeleton whole />}>
        <AskView key={ask.id} ask={ask} own={state.list.some(x => x.asks?.some(y => y.id === ask.id))} onClose={loc.closeAsk} />
      </Suspense>
    );
  }

  if (owner) {
    return (
      <Suspense fallback={<PageSkeleton whole />}>
        <OwnerView
          project={owner}
          onAdd={loc.ownerToIncoming}
        />
      </Suspense>
    );
  }

  return (
    <LibContext.Provider value={{ lib, dispatch: libDispatch }}>
      <div id="app" data-view={card && !wide ? APP_VIEW.EDITOR : view}>
        <nav className="skip" aria-label="Быстрый переход">
          {part ? <a href="#part">К работам</a> : <><a href="#groups">К списку групп</a><a href="#editor" className="skip-ed">К карточке группы</a></>}
        </nav>
        <AppHeader
          name={state.list.find(x => x.id === state.cur)?.name ?? ''}
          nav={nav}
          selected={selected}
          selectedIndex={idx}
          card={card ? SHEET_TITLE[sheet] : undefined}
          backTo={card ? loc.nav.to : undefined}
          saveStatus={saveStatus}
          calc={da}
          drawer={drawer}
          onBack={card ? loc.nav.back ?? closeCard : goBack}
          onDone={card ? closeCard : undefined}
          onDrawer={openDrawer}
          net={part ? 'Частичные работы' : undefined}
          tabs={part ? <PartTabs tab={sheet ? null : partTab} onTab={t => { setSheet(null); setPartTab(t); window.scrollTo(0, 0); }} /> : (
            <AppTabs
              nav={nav}
              calc={da}
              view={view}
              page={sheet === APP_SHEET.WORK || sheet === APP_SHEET.ESTIMATE || sheet === APP_SHEET.PROJECTS || sheet === APP_SHEET.PANEL || sheet === APP_SHEET.TEAM ? sheet : null}
              open={checkOpen}
              onGroups={() => { setSheet(null); tab(APP_VIEW.GROUPS); }}
              onPanel={openPanel}
              onWork={() => setSheet(APP_SHEET.WORK)}
              onEstimate={() => setSheet(APP_SHEET.ESTIMATE)}
            />
          )}
        />

        {part ? (
          <Suspense fallback={<PageSkeleton />}><PartHome key={'part-' + pk} p={part} a={a} onPrint={doPrint} dispatch={dispatch} tab={partTab} onTab={setPartTab} at={partAim} /></Suspense>
        ) : (
        <main className={'workspace' + (strip ? ' has-cp' : '')}>
          {strip && <Suspense fallback={<CockpitSkeleton />}><ProjectStrip key={'cp-' + pk} p={dp} a={da} onAct={onStageAct} onNet={openNet} onTodo={threeCols ? undefined : openTodo} onNew={openNew} onBlank={onBlank} /></Suspense>}
          <GroupList
            key={pk}
            p={dv.p}
            a={dv.a}
            all={dp}
            whole={da}
            board={board}
            onBoard={openBoard}
            onAddBoard={addBoard}
            sel={card ? null : state.sel}
            net={net || grid}
            old={old}
            weak={weak}
            warm={warm}
            onSelect={pick}
            onAdd={addGroup}
            onDelete={deleteLine}
            onFix={fixLine}
            onRenumber={renumber}
            onStage={onStage}
            onStageAct={onStageAct}
            onOpenProj={openProj}
            onOpenNet={openNet}
            onOpenOld={openOld}
            onOpenFloorPlan={openFloorPlan}
            onOpenFloor={openFloor}
            onOpenWeak={openWeak}
            oldVerd={dOldVerd}
            hot={hot}
            onHot={setHot}
            onRooms={openRooms}
            onPlan={openPlan}
            onNew={openNew}
            onBlank={onBlank}
            onSample={onSample}
            onHouseSample={onHouseSample}
            onTodo={openTodo}
          />
          <div className="main-col">
            {net ? (
              <Suspense fallback={<EditorSkeleton />}>
                <NetCard key={'net-' + pk} p={p} a={a} dispatch={dispatch} onClose={closeCard} onOld={netToOld} oldLabel={oldLabel} onGrid={netToGrid} back={loc.nav.back} backTo={loc.nav.to} still={tour.tourOpen} tab={netTab} onTab={setNetTab} />
              </Suspense>
            ) : old ? (
              <Suspense fallback={<EditorSkeleton />}>
                <OldCard key={'old-' + pk} p={p} a={a} dispatch={dispatch} onClose={closeCard} onPrint={doPrint} back={loc.nav.back} backTo={loc.nav.to} />
              </Suspense>
            ) : weak ? (
              <Suspense fallback={<EditorSkeleton />}>
                <WeakCard key={'weak-' + pk} p={p} dispatch={dispatch} onClose={closeCard} back={loc.nav.back} backTo={loc.nav.to} />
              </Suspense>
            ) : warm ? (
              <Suspense fallback={<EditorSkeleton />}>
                <FloorCard key={'warm-' + pk} p={p} dispatch={dispatch} onClose={closeCard} back={loc.nav.back} backTo={loc.nav.to} />
              </Suspense>
            ) : grid ? (
              <Suspense fallback={<EditorSkeleton />}>
                <GridCard key={'grid-' + pk} p={p} a={a} dispatch={dispatch} onClose={closeCard} onPrint={doPrint} onNet={gridToNet} back={loc.nav.back} backTo={loc.nav.to} />
              </Suspense>
            ) : selected?.feed && (beside || view === APP_VIEW.EDITOR) ? (
              <Suspense fallback={<EditorSkeleton />}>
                <FeedCard key={'fc-' + selected.id} l={selected} p={p} a={a} open={board === selected.id} dispatch={dispatch} onOpen={id => { openBoard(id); if (!mediaMatches(BP.desktop)) goBack(); }} onDelete={id => { deleteLine(id); if (!mediaMatches(BP.desktop)) goBack(); }} />
              </Suspense>
            ) : beside || view === APP_VIEW.EDITOR ? (
            <Suspense fallback={<EditorSkeleton />}>
            <Editor
              key={pk}
              l={selected}
              idx={idx}
              a={pv.a}
              boards={p.lines}
              sip={a.house?.sip.drop}
              dispatch={dispatch}
              onPick={pick}
              onDelete={id => { deleteLine(id); if (!mediaMatches(BP.desktop)) goBack(); }}
              photos={p.photos ?? []}
              sent={stageOf(p) > 0 ? p.sent : undefined}
              onFloorPlan={openFloorPlan}
            />
            </Suspense>
            ) : <section className="col col-edit" id="editor" tabIndex={-1} aria-label="Редактор группы" />}
            <aside className="col col-res" aria-label="Итоги расчёта">
              {wide && (
                <Suspense fallback={<SideSkeleton />}>
                  <PanelPane key={'pp-' + pk} mini a={dv.a} sel={card ? null : state.sel} hot={hot} onHot={setHot} onMore={openPanel} />
                  <TodoBox key={'td-' + pk} a={da} onGroup={pick} onFix={onCheckFix} />
                  <Summary key={'s-side-' + pk} a={da} onBalance={balance} />
                </Suspense>
              )}
            </aside>
          </div>
        </main>
        )}

        {join && !tourOpen && <Suspense fallback={null}><JoinSheet key={join.code} at={join} onClose={loc.closeJoin} onJoined={() => { loc.closeJoin(); openTeamAt({ id: '', lead: join.lead }); }} /></Suspense>}
        <SheetNavContext.Provider value={sheetNav}>
        <Hold open={sheet === APP_SHEET.QUOTE}><QuoteSheet key={pk} open={sheet === APP_SHEET.QUOTE} onClose={closeSheet} p={p} /></Hold>
        <Hold open={sheet === APP_SHEET.NORMS}><NormSheet open={sheet === APP_SHEET.NORMS} onClose={closeSheet} a={a} onGroup={openGroup} /></Hold>
        <Hold open={sheet === APP_SHEET.CALL}><CallSheet key={pk} open={sheet === APP_SHEET.CALL} onClose={closeSheet} p={p} a={a} dispatch={dispatch} onPrint={doPrint} /></Hold>
        <Hold open={sheet === APP_SHEET.PROJECTS} wait="page"><ProjectsSheet open={sheet === APP_SHEET.PROJECTS} onClose={closeSheet} state={state} p={p} dispatch={dispatch} onLib={() => pushSheet(APP_SHEET.LIBRARY)} onNew={openNew} onBlank={onBlank} onSample={onSample} onHouseSample={onHouseSample} onAct={onStageAct} onEstimate={() => setSheet(APP_SHEET.ESTIMATE)} onNudge={setNudge} onTeam={openTeamAt} at={hubAim} /></Hold>
        <Hold open={sheet === APP_SHEET.TEAM} wait="page"><TeamSheet open={sheet === APP_SHEET.TEAM} onClose={closeSheet} list={state.list} dispatch={dispatch} place={teamAt} onPlace={setTeamAt} onProject={id => { setSheet(null); if (id !== state.cur) dispatch({ t: 'openProject', id }); }} /></Hold>
        <Hold open={sheet === APP_SHEET.PLAN}><PlanSheet key={pk} open={sheet === APP_SHEET.PLAN} onClose={closeSheet} p={p} dispatch={dispatch} gas={planGas} onFloorPlan={openFloorPlan} /></Hold>
        <Hold open={sheet === APP_SHEET.FLOOR_PLAN}><FloorPlan key={pk} open={sheet === APP_SHEET.FLOOR_PLAN} onClose={closeSheet} p={p} a={a} sel={state.sel} dispatch={dispatch} onPrint={doPrint} /></Hold>
        <Hold open={sheet === APP_SHEET.NEW_PROJECT}><NewProjectSheet open={sheet === APP_SHEET.NEW_PROJECT} onClose={closeSheet} house={newHouse} count={state.list.length} dispatch={dispatch} onPlan={newToPlan} /></Hold>
        <Hold open={sheet === APP_SHEET.LIBRARY}><LibSheet open={sheet === APP_SHEET.LIBRARY} onClose={closeSheet} /></Hold>
        <Hold open={sheet === APP_SHEET.COMPARE}><CompareSheet key={pk} open={sheet === APP_SHEET.COMPARE} onClose={closeSheet} p={p} a={a} /></Hold>
        <Hold open={sheet === APP_SHEET.ROOMS}><RoomsSheet key={pk} open={sheet === APP_SHEET.ROOMS} onClose={closeSheet} p={p} dispatch={dispatch} /></Hold>
        <Hold open={sheet === APP_SHEET.ESTIMATE} wait="page"><EstimateSheet key={pk} still={tour.tourOpen} onAdd={() => { setSheet(null); addGroup('socket'); }} open={sheet === APP_SHEET.ESTIMATE} onClose={closeSheet} p={p} a={a} onPrint={doPrint} onShop={() => pushSheet(APP_SHEET.SHOP)} onCompare={() => pushSheet(APP_SHEET.COMPARE)} onReply={openReply} dispatch={dispatch} /></Hold>
        <Hold open={sheet === APP_SHEET.PANEL} wait="page"><PanelSheet key={pk} open={sheet === APP_SHEET.PANEL} onClose={closeSheet} p={p} a={a} dispatch={dispatch} onPrint={doPrint} tab={tabOf(APP_SHEET.PANEL)} onTab={onPanelTab} sel={state.sel} hot={hot} onHot={setHot} onPick={selectLine} onOpenGroup={openGroup} board={board} onBoard={openBoard} onAdd={() => { setSheet(null); addGroup('socket'); }} onRooms={openRooms} focus={measFocus} /></Hold>
        <Hold open={todo}><TodoSheet open={todo} onClose={closeTodo} a={da} onGroup={pick} onFix={onCheckFix} /></Hold>
        <Hold open={sheet === APP_SHEET.SHOP}><ShopSheet key={pk} open={sheet === APP_SHEET.SHOP} onClose={closeSheet} p={p} a={a} dispatch={dispatch} tab={tabOf(APP_SHEET.SHOP) ?? 'buy'} onTab={onShopTab} /></Hold>
        <Toaster />
        <StatsSlot page={sheet ? sheet + (tabOf(sheet) ? '/' + tabOf(sheet) : '') : view} ask={!tourOpen && !signing && !incoming && !loc.locked && !join} print={printing ? printModes.join('+') : undefined} stage={{ id: p.id, n: stageOf(p) }} />
        <CloudSlot ready={ready && !viewOnly && !state.train} list={state.list} sync={state.sync} dispatch={dispatch} stopped={saveStatus === 'conflict'} onEstimate={openEstimateOf} onAsks={openAsksOf} onTeam={openTeamAt} />
        <NoticeSlot ready={ready && !state.train} open={notices} onClose={closeNotices} list={state.list} cur={state.cur} lib={lib} dispatch={dispatch} onGo={goPlace} />
        <AccountSlot list={state.list} onEntered={onEntered} />
        <HoverTips />
        <Hold open={sheet === APP_SHEET.WORK} wait="page"><WorkSheet key={pk} open={sheet === APP_SHEET.WORK} onClose={closeSheet} p={p} a={a} dispatch={dispatch} onPrint={doPrint} tab={tabOf(APP_SHEET.WORK)} onTab={onWorkTab} onBrand={() => pushSheet(APP_SHEET.LIBRARY)} onMeta={() => pushSheet(APP_SHEET.PROJECTS)} onMeas={openMeas} onAdd={() => { setSheet(null); addGroup('socket'); }} /></Hold>
        </SheetNavContext.Provider>
        <Hold open={drawer}><ObjectDrawer open={drawer} onClose={closeDrawer} p={dp} calc={da} list={state.list} cur={state.cur} nav={nav} onStage={onStage} onStageAct={onStageAct} onLink={() => setSheet(APP_SHEET.ESTIMATE)} onExpand={() => void expandProject(p, dispatch)} onFile={() => saveProjectFile(p)} onTeam={ACCOUNT_ON && !p.sample ? () => openTeamAt({ id: p.id }) : undefined} /></Hold>
        {problem && <Suspense fallback={null}><ProblemSheet open onClose={() => setProblem(false)} /></Suspense>}
        <IncomingSheet project={incoming} onAccept={acceptIncoming} onDecline={loc.dropIncoming} />
        <LockedLinkSheet link={loc.locked} onUnlock={loc.unlock} onCancel={loc.dropLocked} />
        {(loc.approval || loc.orderReply) && <Suspense fallback={null}><ApprovalSheet approval={loc.approval} order={loc.orderReply} reply={loc.reply} list={state.list} onApply={applyApproval} onOrder={applyOrderReply} onClose={closeReply} /></Suspense>}
        {nudged && <Suspense fallback={null}><NudgeSheet key={nudged.id} p={nudged} dispatch={dispatch} onClose={() => setNudge(null)} /></Suspense>}
        <Hold open={tourOpen} wait="none">{tourOpen && <Onboarding onScene={tour.onTourScene} onPlace={tour.onTaskPlace} onTrain={onTrain} onClose={tour.closeTour} onFinish={tour.finishTour} own={state.list.some(x => !x.sample)} mode={tour.tourMode} first={tour.first} />}</Hold>
      </div>
      <Hold open={printing} wait="none">{printModes.map(m => <PrintDoc key={m} p={p} a={a} mode={m} />)}</Hold>
    </LibContext.Provider>
  );
}
