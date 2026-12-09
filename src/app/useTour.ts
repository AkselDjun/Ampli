import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Dispatch } from 'react';
import type { Line } from '../core/types';
import type { Action } from '../store/reducer';
import { useStable } from '../ui/hold';
import { BP, mediaMatches } from '../ui/media';
import type { TourFinish } from '../ui/Onboarding';
import { chapterHintPending, freshPending, markChapterHint, markFreshSeen, onboardingPending } from '../features/onboarding/storage';
import { TOUR_CHAPTER, TOUR_MODE, TOUR_SCENE } from '../features/onboarding/model';
import type { TourChapter, TourMode, TourScene } from '../features/onboarding/model';
import { sheetForTourScene } from './navigation';
import { APP_SHEET, APP_VIEW } from './types';
import type { AppSheet, AppView, SheetId, SheetNav } from './types';

export const FRESH_HINT = 'Черновик по планировке, реконструкция, живой щиток, подписи и согласование сметы';

const SCENE_TAB: Partial<Record<TourScene, string>> = {
  [TOUR_SCENE.REPORT]: 'groups',
  [TOUR_SCENE.ESTIMATE]: 'estimate',
  [TOUR_SCENE.PANEL]: 'meas',
  [TOUR_SCENE.WORK]: 'check'
};

export interface TourDeps {
  atStart: boolean;
  quiet: boolean;
  sheet: SheetId;
  tab?: string;
  nav: SheetNav;
  lines: Line[];
  dispatch: Dispatch<Action>;
  setSheet: (sheet: SheetId) => void;
  openSheet: (sheet: AppSheet, tab?: string) => void;
  setView: (view: AppView) => void;
  closePalette: () => void;
}

export interface TourApi {
  tourOpen: boolean;
  tourChapter: TourChapter | undefined;
  tourMode: TourMode;
  sheetNav: SheetNav;
  startTour: () => void;
  fresh: boolean;
  openFresh: () => void;
  onTourScene: (scene: TourScene) => void;
  closeTour: () => void;
  finishTour: (choice: TourFinish) => void;
}

export function useTour(d: TourDeps): TourApi {
  const { atStart, quiet, sheet, tab, nav, lines, dispatch, setSheet, openSheet, setView, closePalette } = d;
  const [tourOpen, setTourOpen] = useState(atStart);
  const [tourChapter, setTourChapter] = useState<TourChapter | undefined>(undefined);
  const [tourMode, setTourMode] = useState<TourMode>(TOUR_MODE.FULL);
  const [fresh, setFresh] = useState(() => !atStart && !quiet && freshPending());
  const [hintCh, setHintCh] = useState<TourChapter | null>(null);

  const firstLine = lines[0]?.id;
  const onTourScene = useCallback((scene: TourScene) => {
    closePalette();
    if (scene === TOUR_SCENE.HOME) {
      setSheet(null);
      setView(APP_VIEW.GROUPS);
    } else if (scene === TOUR_SCENE.EDITOR || scene === TOUR_SCENE.WIRING) {
      setSheet(null);
      if (firstLine) dispatch({ t: 'select', id: firstLine });
      setView(mediaMatches(BP.desktop) ? APP_VIEW.GROUPS : APP_VIEW.EDITOR);
    } else {
      setView(APP_VIEW.GROUPS);
      const target = sheetForTourScene(scene);
      if (target) openSheet(target, SCENE_TAB[scene]);
      else setSheet(null);
    }
  }, [firstLine, closePalette, dispatch, openSheet, setSheet, setView]);

  useEffect(() => {
    const ch = sheet === APP_SHEET.WORK ? TOUR_CHAPTER.BUILD : (sheet === APP_SHEET.REPORT ? TOUR_CHAPTER.HANDOVER : null);
    if (!ch || tourOpen || onboardingPending() || !chapterHintPending(ch)) return;
    const t = window.setTimeout(() => {
      markChapterHint(ch);
      setHintCh(ch);
    }, 0);
    return () => window.clearTimeout(t);
  }, [sheet, tourOpen]);

  const [hintTab, setHintTab] = useState<string | undefined>(undefined);
  if (hintCh !== null && hintTab === undefined && tab !== undefined) setHintTab(tab);
  if (hintCh !== null && hintTab !== undefined && tab !== undefined && tab !== hintTab) {
    setHintCh(null);
    setHintTab(undefined);
  }
  const hintOn = hintCh !== null && ((hintCh === TOUR_CHAPTER.BUILD && sheet === APP_SHEET.WORK) || (hintCh === TOUR_CHAPTER.HANDOVER && sheet === APP_SHEET.REPORT));
  const sheetNav = useMemo(() => (hintOn && hintCh ? {
    ...nav,
    hint: {
      text: hintCh === TOUR_CHAPTER.BUILD ? 'Покажем щиток, проводку и чек-лист за минуту.' : 'Покажем схему и смету за минуту.',
      label: 'Показать',
      run: () => { setHintCh(null); setTourChapter(hintCh); setTourOpen(true); },
      close: () => setHintCh(null)
    }
  } : nav), [hintOn, hintCh, nav]);

  const closeTour = useCallback(() => {
    setTourChapter(undefined);
    setTourMode(TOUR_MODE.FULL);
    setTourOpen(false);
    setSheet(null);
    setView(APP_VIEW.GROUPS);
  }, [setSheet, setView]);

  const finishTour = useStable((choice: TourFinish) => {
    if (choice === 'create') setSheet(APP_SHEET.NEW_PROJECT);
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

  return { tourOpen, tourChapter, tourMode, sheetNav, startTour, fresh, openFresh, onTourScene, closeTour, finishTour };
}
