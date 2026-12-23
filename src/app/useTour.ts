import { useCallback, useEffect, useMemo, useState } from 'react';
import { useStable } from '../ui/hold';
import type { TourFinish } from '../ui/Onboarding';
import { freshPending, markFreshSeen, markSectionHint, onboardingPending, sectionHintPending } from '../features/onboarding/storage';
import { SECTION_HINTS } from '../features/onboarding/hints';
import { TOUR_MODE, TOUR_SCENE } from '../features/onboarding/model';
import type { SectionHint, TourMode, TourScene } from '../features/onboarding/model';
import { sheetForTourScene } from './navigation';
import { APP_SHEET, APP_VIEW } from './types';
import type { AppSheet, AppView, SheetId, SheetNav } from './types';

export const FRESH_HINT = 'Подщитки, КЗ в группе, раскрой кабеля, поиск неисправности и работа без интернета';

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
  closeTour: () => void;
  finishTour: (choice: TourFinish) => void;
}

export function useTour(d: TourDeps): TourApi {
  const { atStart, quiet, sheet, tab, nav, setSheet, openSheet, setView, onNew } = d;
  const [first, setFirst] = useState(atStart);
  const [tourOpen, setTourOpen] = useState(atStart);
  const [tourMode, setTourMode] = useState<TourMode>(TOUR_MODE.FULL);
  const [fresh, setFresh] = useState(() => !atStart && !quiet && freshPending());
  const [hintSec, setHintSec] = useState<SectionHint | null>(null);

  const onTourScene = useCallback((scene: TourScene) => {
    setView(APP_VIEW.GROUPS);
    const target = sheetForTourScene(scene);
    if (target) openSheet(target, SCENE_TAB[scene]);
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
    setTourMode(TOUR_MODE.FULL);
    setTourOpen(false);
    setSheet(null);
    setView(APP_VIEW.GROUPS);
  }, [setSheet, setView]);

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

  return { first, tourOpen, tourMode, sheetNav, startTour, fresh, openFresh, onTourScene, closeTour, finishTour };
}
