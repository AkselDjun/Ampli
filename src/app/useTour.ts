import { useCallback, useEffect, useMemo, useState } from 'react';
import { useStable } from '../ui/hold';
import type { TourFinish } from '../ui/Onboarding';
import { freshPending, markFreshSeen, markSectionHint, onboardingPending, sectionHintPending } from '../features/onboarding/storage';
import { SECTION_HINTS } from '../features/onboarding/hints';
import { TASK_PLACE, TOUR_MODE, TOUR_SCENE } from '../features/onboarding/model';
import type { SectionHint, TaskPlace, TourMode, TourScene } from '../features/onboarding/model';
import { sheetForTask, sheetForTourScene } from './navigation';
import { BP, mediaMatches } from '../ui/media';
import { APP_SHEET, APP_VIEW } from './types';
import type { AppSheet, AppView, SheetId, SheetNav } from './types';

export const FRESH_HINT = 'Уведомления о сроках, нарушениях и устаревшей смете, свои напоминания, частичные работы от старой проводки до отчёта заказчику, сроки по всем объектам с календарём, смета, акт и протокол файлом PDF, оплата по частям с остатком, щиток в трёх видах с поиском линии, квартира в 3D с мебелью, отделкой и светом, точные размеры стен, подщитки и работа без интернета';

export const sectionOf = (sheet: SheetId, tab: string | undefined): SectionHint | null => {
  if (sheet === APP_SHEET.LIBRARY) return 'library';
  if (sheet === APP_SHEET.WORK && tab === 'walk') return 'walk';
  if (sheet === APP_SHEET.ESTIMATE) return 'estimate';
  if (sheet === APP_SHEET.PANEL && (tab === 'steps' || tab === 'assembly')) return 'steps';
  return null;
};

const SCENE_TAB: Partial<Record<TourScene, string>> = {
  [TOUR_SCENE.PANEL]: 'board',
  [TOUR_SCENE.WORK]: 'check'
};

export interface TourDeps {
  atStart: boolean;
  quiet: boolean;
  sheet: SheetId;
  tab?: string;
  nav: SheetNav;
  setSheet: (sheet: SheetId) => void;
  openSheet: (sheet: AppSheet, tab?: string) => void;
  setView: (view: AppView) => void;
  onNew: (house: boolean) => void;
  onTrainOff: () => void;
}

export interface TourApi {
  tourOpen: boolean;
  tourMode: TourMode;
  first: boolean;
  sheetNav: SheetNav;
  startTour: () => void;
  fresh: boolean;
  openFresh: () => void;
  onTourScene: (scene: TourScene) => void;
  onTaskPlace: (at: TaskPlace) => void;
  closeTour: () => void;
  finishTour: (choice: TourFinish) => void;
}

export function useTour(d: TourDeps): TourApi {
  const { atStart, quiet, sheet, tab, nav, setSheet, openSheet, setView, onNew, onTrainOff } = d;
  const [first, setFirst] = useState(atStart);
  const [tourOpen, setTourOpen] = useState(atStart);
  const [tourMode, setTourMode] = useState<TourMode>(TOUR_MODE.TASKS);
  const [fresh, setFresh] = useState(() => !atStart && !quiet && freshPending());
  const [hintSec, setHintSec] = useState<SectionHint | null>(null);

  const onTourScene = useCallback((scene: TourScene) => {
    setView(APP_VIEW.GROUPS);
    const target = sheetForTourScene(scene);
    if (target) openSheet(target, SCENE_TAB[scene]);
    else setSheet(null);
  }, [openSheet, setSheet, setView]);

  const onTaskPlace = useCallback((at: TaskPlace) => {
    setView(at === TASK_PLACE.GROUP && !mediaMatches(BP.desktop) ? APP_VIEW.EDITOR : APP_VIEW.GROUPS);
    const target = sheetForTask(at);
    if (target) openSheet(...target);
    else setSheet(null);
  }, [openSheet, setSheet, setView]);

  const section = sectionOf(sheet, tab);
  useEffect(() => {
    if (tourOpen || onboardingPending()) return;
    if (!section || !sectionHintPending(section)) return;
    const t = window.setTimeout(() => {
      markSectionHint(section);
      setHintSec(section);
    }, 0);
    return () => window.clearTimeout(t);
  }, [section, tourOpen]);

  if (hintSec !== null && hintSec !== section) setHintSec(null);
  const shown = hintSec === section ? hintSec : null;
  const sheetNav = useMemo(() => (shown ? { ...nav, hint: { text: SECTION_HINTS[shown], close: () => setHintSec(null) } } : nav), [shown, nav]);

  const closeTour = useCallback(() => {
    setFirst(false);
    setTourMode(TOUR_MODE.TASKS);
    setTourOpen(false);
    onTrainOff();
    setSheet(null);
    setView(APP_VIEW.GROUPS);
  }, [setSheet, setView, onTrainOff]);

  const finishTour = useStable((choice: TourFinish) => {
    if (choice !== 'stay') onNew(choice === 'house');
  });

  const openFresh = useCallback(() => {
    markFreshSeen();
    setFresh(false);
    setSheet(null);
    setTourMode(TOUR_MODE.FRESH);
    setTourOpen(true);
  }, [setSheet]);

  const startTour = useCallback(() => {
    setSheet(null);
    setTourOpen(true);
  }, [setSheet]);

  return { first, tourOpen, tourMode, sheetNav, startTour, fresh, openFresh, onTourScene, onTaskPlace, closeTour, finishTour };
}
