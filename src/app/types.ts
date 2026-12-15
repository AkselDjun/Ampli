import type { Calc, Line, Project } from '../core/types';
import type { StageAct } from '../core/stage';

export const APP_VIEW = {
  GROUPS: 'groups',
  EDITOR: 'edit',
  PANEL: 'panel'
} as const;

export type AppView = typeof APP_VIEW[keyof typeof APP_VIEW];

export const APP_SHEET = {
  NETWORK: 'net',
  PROJECTS: 'proj',
  REPORT: 'rep',
  WORK: 'work',
  LIBRARY: 'lib',
  COMPARE: 'cmp',
  ROOMS: 'rooms',
  SHOP: 'shop',
  OLD_WIRING: 'old',
  FLOOR: 'floor',
  WEAK: 'weak',
  PLAN: 'plan',
  NEW_PROJECT: 'new',
  QUOTE: 'quote'
} as const;

export type AppSheet = typeof APP_SHEET[keyof typeof APP_SHEET];
export type SheetId = AppSheet | null;
export type SaveStatus = 'saved' | 'saving' | 'error' | 'conflict';
export type { CheckFix as HeaderCheckFix } from '../core/checks';

export interface SheetHint {
  text: string;
  label?: string;
  run?: () => void;
  close: () => void;
}

export interface SheetNav {
  shown?: () => void;
  back?: () => void;
  to?: string;
  hint?: SheetHint;
}

export interface NavActions {
  project: (id: string) => void;
  newProject: () => void;
  projects: () => void;
  network: () => void;
  share: () => void;
  library: () => void;
  tour: () => void;
  whatsNew?: () => void;
  keys: () => void;
  rooms: () => void;
  plan: () => void;
  oldWiring: () => void;
  compare: () => void;
  floor: () => void;
  weak: () => void;
  quote: () => void;
  shop: () => void;
}

export interface AppHeaderProps {
  p: Project;
  onStage: (n: number) => void;
  onStageAct: (a: StageAct) => void;
  list: readonly Project[];
  cur: string;
  nav: NavActions;
  selected: Line | null;
  selectedIndex: number;
  saveStatus: SaveStatus;
  calc: Calc;
  onBack: () => void;
  onNetwork: () => void;
}

export interface AppTabsProps {
  nav: NavActions;
  calc: Calc;
  view: AppView;
  page: SheetId;
  open: number;
  onGroups: () => void;
  onPanel: () => void;
  onWork: () => void;
  onReport: () => void;
}

export type ProjStart = 'main' | 'share';
