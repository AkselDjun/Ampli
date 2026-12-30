import type { ReactNode } from 'react';
import type { Calc, Line, Project } from '../core/types';
import type { StageAct } from '../core/stage';

export const APP_VIEW = {
  GROUPS: 'groups',
  EDITOR: 'edit'
} as const;

export type AppView = typeof APP_VIEW[keyof typeof APP_VIEW];

export const APP_SHEET = {
  NETWORK: 'net',
  PROJECTS: 'proj',
  ESTIMATE: 'est',
  PANEL: 'panel',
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
  QUOTE: 'quote',
  NORMS: 'norms',
  CALL: 'call',
  GRID: 'grid',
  FLOOR_PLAN: 'fplan',
  TEAM: 'team'
} as const;

export type AppSheet = typeof APP_SHEET[keyof typeof APP_SHEET];
export type SheetId = AppSheet | null;
export type SaveStatus = 'saved' | 'saving' | 'error' | 'conflict';
export type { CheckFix as HeaderCheckFix } from '../core/checks';

export interface SheetHint {
  text: string;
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
  problem: () => void;
  library: () => void;
  notices: () => void;
  tour: () => void;
  whatsNew?: () => void;
  plan: () => void;
  floorPlan: () => void;
  team?: () => void;
  house: boolean;
  oldWiring: () => void;
  call: () => void;
  quote: () => void;
  norms: () => void;
}

export interface AppHeaderProps {
  name: string;
  nav: NavActions;
  selected: Line | null;
  selectedIndex: number;
  card?: string;
  backTo?: string;
  saveStatus: SaveStatus;
  calc: Calc;
  net?: string;
  drawer: boolean;
  tabs: ReactNode;
  onBack: () => void;
  onDone?: () => void;
  onDrawer: () => void;
}

export interface ObjectDrawerProps {
  open: boolean;
  onClose: () => void;
  p: Project;
  calc: Calc;
  list: readonly Project[];
  cur: string;
  nav: NavActions;
  onStage: (n: number) => void;
  onStageAct: (a: StageAct) => void;
  onLink: () => void;
  onFile: () => void;
  onTeam?: () => void;
  onExpand?: () => void;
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
  onEstimate: () => void;
}

