import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Dispatch } from 'react';
import type { Line } from '../core/types';
import type { Action } from '../store/reducer';
import { useStable } from '../ui/hold';
import { BP, mediaMatches } from '../ui/media';
import type { TourFinish } from '../ui/Onboarding';
import { chapterHintPending, freshPending, markChapterHint, markFreshSeen, markSectionHint, onboardingPending, sectionHintPending } from '../features/onboarding/storage';
import { SECTION_HINTS } from '../features/onboarding/hints';
import { TOUR_CHAPTER, TOUR_MODE, TOUR_SCENE } from '../features/onboarding/model';
import type { SectionHint, TourChapter, TourMode, TourScene } from '../features/onboarding/model';
import { sheetForTourScene } from './navigation';
import { APP_SHEET, APP_VIEW } from './types';
import type { AppSheet, AppView, SheetId, SheetNav } from './types';

export const FRESH_HINT = 'Черновой обход, «Мои данные», ориентировочные цены, изменения после сметы и кривая C для насосов';

export const sectionOf = (sheet: SheetId, tab: string | undefined): SectionHint | null => {
  if (sheet === APP_SHEET.LIBRARY) return 'library';
  if (sheet === APP_SHEET.WORK && tab === 'walk') return 'walk';
  if (sheet === APP_SHEET.ESTIMATE) return 'estimate';
  if (sheet === APP_SHEET.PANEL && (tab === 'steps' || tab === 'assembly')) return 'steps';
  return null;
};

const SCENE_TAB: Partial<Record<TourScene, string>> = {
  [TOUR_SCENE.REPORT]: 'scheme',
  [TOUR_SCENE.PANEL]: 'meas',
  [TOUR_SCENE.WALK]: 'walk',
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
  onNew: (house: boolean) => void;
}

export interface TourApi {
  tourOpen: boolean;
  tourChapter: TourChapter | undefined;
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
  const { atStart, quiet, sheet, tab, nav, lines, dispatch, setSheet, openSheet, setView, onNew } = d;
  const [first, setFirst] = useState(atStart);
  const [tourOpen, setTourOpen] = useState(atStart);
  const [tourChapter, setTourChapter] = useState<TourChapter | undefined>(undefined);
  const [tourMode, setTourMode] = useState<TourMode>(TOUR_MODE.FULL);
  const [fresh, setFresh] = useState(() => !atStart && !quiet && freshPending());
  const [hintCh, setHintCh] = useState<TourChapter | null>(null);
  const [hintSec, setHintSec] = useState<SectionHint | null>(null);

  const firstLine = lines[0]?.id;
  const onTourScene = useCallback((scene: TourScene) => {
    if (scene === TOUR_SCENE.HOME) {
      setSheet(null);
      setView(APP_VIEW.GROUPS);
    } else if (scene === TOUR_SCENE.EDITOR) {
      setSheet(null);
      if (firstLine) dispatch({ t: 'select', id: firstLine });
      setView(mediaMatches(BP.desktop) ? APP_VIEW.GROUPS : APP_VIEW.EDITOR);
    } else {
      setView(APP_VIEW.GROUPS);
      const target = sheetForTourScene(scene);
      if (target) openSheet(target, SCENE_TAB[scene]);
      else setSheet(null);
    }
  }, [firstLine, dispatch, openSheet, setSheet, setView]);

  const section = sectionOf(sheet, tab);
  useEffect(() => {
    if (tourOpen || onboardingPending()) return;
    const ch = sheet === APP_SHEET.WORK ? TOUR_CHAPTER.BUILD : (sheet === APP_SHEET.ESTIMATE ? TOUR_CHAPTER.HANDOVER : null);
    const chapterFirst = !!ch && chapterHintPending(ch);
    if (!chapterFirst && (!section || !sectionHintPending(section))) return;
    const t = window.setTimeout(() => {
      if (chapterFirst && ch) {
        markChapterHint(ch);
        setHintCh(ch);
      } else if (section) {
        markSectionHint(section);
        setHintSec(section);
      }
    }, 0);
    return () => window.clearTimeout(t);
  }, [sheet, section, tourOpen]);

  const [hintTab, setHintTab] = useState<string | undefined>(undefined);
  const chSheet = hintCh === TOUR_CHAPTER.BUILD ? APP_SHEET.WORK : hintCh === TOUR_CHAPTER.HANDOVER ? APP_SHEET.ESTIMATE : null;
  if (hintCh !== null && sheet !== chSheet) {
    setHintCh(null);
    setHintTab(undefined);
  }
  if (hintCh !== null && hintTab === undefined && tab !== undefined) setHintTab(tab);
  if (hintCh !== null && hintTab !== undefined && tab !== undefined && tab !== hintTab) {
    setHintCh(null);
    setHintTab(undefined);
  }
  const chOn = hintCh !== null && ((hintCh === TOUR_CHAPTER.BUILD && sheet === APP_SHEET.WORK) || (hintCh === TOUR_CHAPTER.HANDOVER && sheet === APP_SHEET.ESTIMATE));
  if (hintSec !== null && hintSec !== section) setHintSec(null);
  const secOn = !chOn && hintSec !== null && hintSec === section;
  const sheetNav = useMemo(() => {
    if (chOn && hintCh) {
      return {
        ...nav,
        hint: {
          text: hintCh === TOUR_CHAPTER.BUILD ? 'Покажем обход, щиток и приёмку за минуту.' : 'Покажем схему, смету и реквизиты за минуту.',
          label: 'Показать',
          run: () => { setHintCh(null); setTourChapter(hintCh); setTourOpen(true); },
          close: () => setHintCh(null)
        }
      };
    }
    if (secOn && hintSec) return { ...nav, hint: { text: SECTION_HINTS[hintSec], close: () => setHintSec(null) } };
    return nav;
  }, [chOn, secOn, hintCh, hintSec, nav]);

  const closeTour = useCallback(() => {
    setFirst(false);
    setTourChapter(undefined);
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

  return { first, tourOpen, tourChapter, tourMode, sheetNav, startTour, fresh, openFresh, onTourScene, closeTour, finishTour };
}
