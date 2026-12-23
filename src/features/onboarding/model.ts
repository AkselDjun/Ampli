export const TOUR_SCENE = {
  HOME: 'home',
  PANEL: 'panel',
  ESTIMATE: 'estimate',
  WORK: 'work'
} as const;

export type TourScene = typeof TOUR_SCENE[keyof typeof TOUR_SCENE];

export const TOUR_MODE = {
  FULL: 'full',
  FRESH: 'fresh'
} as const;

export type TourMode = typeof TOUR_MODE[keyof typeof TOUR_MODE];

export type SectionHint = 'walk' | 'estimate' | 'steps' | 'library';

export interface TourFact {
  name: string;
  text: string;
  account?: boolean;
}

export interface OnboardingStep {
  id: string;
  scene: TourScene;
  title: string;
  compactTitle?: string;
  text: string;
  facts: readonly TourFact[];
  news?: readonly TourFact[];
  hint?: SectionHint;
  target: string;
}

export const titleFor = (step: OnboardingStep, compact: boolean): string => (compact && step.compactTitle) || step.title;

export const factsFor = (step: OnboardingStep, mode: TourMode, account: boolean): readonly TourFact[] => ((mode === TOUR_MODE.FRESH ? step.news : step.facts) ?? []).filter(f => account || !f.account);

export const stepsFor = (steps: readonly OnboardingStep[], mode: TourMode, account: boolean): readonly OnboardingStep[] => steps.filter(s => factsFor(s, mode, account).length > 0);

export const clampStep = (steps: readonly OnboardingStep[], i: number): number => Math.min(Math.max(0, Math.trunc(Number.isFinite(i) ? i : 0)), Math.max(0, steps.length - 1));

export const minutesFor = (steps: number): number => Math.max(1, Math.round(steps * 12 / 60));
