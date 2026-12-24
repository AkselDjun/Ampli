export const TOUR_SCENE = {
  HOME: 'home',
  PANEL: 'panel',
  ESTIMATE: 'estimate',
  WORK: 'work'
} as const;

export type TourScene = typeof TOUR_SCENE[keyof typeof TOUR_SCENE];

export const TASK_PLACE = {
  HOME: 'home',
  GROUP: 'group',
  PANEL: 'panel',
  BUILD: 'build',
  MEAS: 'meas',
  ESTIMATE: 'estimate',
  CHECK: 'check',
  DOCS: 'docs',
  LIBRARY: 'library',
  PLAN: 'plan'
} as const;

export type TaskPlace = typeof TASK_PLACE[keyof typeof TASK_PLACE];

export const TOUR_MODE = {
  TASKS: 'tasks',
  FRESH: 'fresh'
} as const;

export type TourMode = typeof TOUR_MODE[keyof typeof TOUR_MODE];

export type SectionHint = 'walk' | 'estimate' | 'steps' | 'library';

export interface TourFact {
  name: string;
  text: string;
  account?: boolean;
}

export interface NewsStep {
  id: string;
  scene: TourScene;
  title: string;
  compactTitle?: string;
  news: readonly TourFact[];
  target: string;
}

export interface TaskStep {
  at: TaskPlace;
  act: 'press' | 'fill' | 'look';
  title: string;
  compactTitle?: string;
  text: string;
  compactText?: string;
  target: string;
  label?: RegExp;
  zone?: string;
  value?: string;
  pick?: string;
  done?: string;
  own?: boolean;
  menu?: boolean;
}

export interface TourTask {
  id: string;
  title: string;
  about: string;
  hint?: SectionHint;
  steps: readonly TaskStep[];
}

export const titleFor = (step: { title: string; compactTitle?: string }, compact: boolean): string => (compact && step.compactTitle) || step.title;

export const textFor = (step: { text: string; compactText?: string }, compact: boolean): string => (compact && step.compactText) || step.text;

export const factsFor = (step: NewsStep, account: boolean): readonly TourFact[] => step.news.filter(f => account || !f.account);

export const newsFor = (steps: readonly NewsStep[], account: boolean): readonly NewsStep[] => steps.filter(s => factsFor(s, account).length > 0);

export const clampStep = (steps: readonly unknown[], i: number): number => Math.min(Math.max(0, Math.trunc(Number.isFinite(i) ? i : 0)), Math.max(0, steps.length - 1));

export const backStep = (steps: readonly TaskStep[], i: number): number => {
  let k = i - 1;
  while (k > 0 && steps[k].menu) k--;
  return clampStep(steps, k);
};

export const nextTask = (tasks: readonly TourTask[], done: readonly string[]): number => {
  const i = tasks.findIndex(t => !done.includes(t.id));
  return i < 0 ? 0 : i;
};
