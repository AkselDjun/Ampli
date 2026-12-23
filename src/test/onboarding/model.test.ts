import { describe, expect, it } from 'vitest';
import { TOUR_MODE, TOUR_SCENE, clampStep, factsFor, minutesFor, stepsFor, titleFor } from '../../features/onboarding/model';
import type { OnboardingStep } from '../../features/onboarding/model';
import { ONBOARDING_STEPS } from '../../features/onboarding/steps';
import { sheetForTourScene } from '../../app/navigation';
import { APP_SHEET } from '../../app/types';

const ALL = ONBOARDING_STEPS;
const FRESH = stepsFor(ALL, TOUR_MODE.FRESH, true);
const byId = (id: string): OnboardingStep => {
  const s = ALL.find(x => x.id === id);
  if (!s) throw new Error('missing step ' + id);
  return s;
};
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

describe('onboarding content', () => {
  it('walks through the sections in the order of the header and fits in a minute', () => {
    expect(ALL.map(s => s.id)).toEqual(['groups', 'panel', 'estimate', 'work', 'tools', 'me']);
    expect(minutesFor(ALL.length)).toBe(1);
    expect(minutesFor(FRESH.length)).toBe(1);
  });

  it.each(ALL.map(s => [s.id, s] as const))('keeps step %s easy to read', (_, s) => {
    expect(s.title.length).toBeLessThanOrEqual(24);
    expect(words(s.text)).toBeLessThanOrEqual(20);
    expect(s.text).toMatch(/\.$/);
    expect(s.facts).toHaveLength(3);
    for (const f of [...s.facts, ...(s.news ?? [])]) {
      expect(f.name.length, f.name).toBeLessThanOrEqual(16);
      expect(f.text.length, f.text).toBeLessThanOrEqual(56);
      expect(f.text, f.text).not.toMatch(/\.$/);
    }
    expect(JSON.stringify(s)).not.toMatch(/только на этом устройстве|табло|Ctrl|\s{2,}/i);
  });

  it('opens the section it talks about and stays on the main screen for the rest', () => {
    expect(ALL.map(s => sheetForTourScene(s.scene))).toEqual([null, APP_SHEET.PANEL, APP_SHEET.ESTIMATE, APP_SHEET.WORK, null, null]);
    expect(byId('tools').scene).toBe(TOUR_SCENE.HOME);
  });

  it('names the tools as the tab of the phone does', () => {
    expect(titleFor(byId('tools'), true)).toBe('Ещё');
    expect(titleFor(byId('tools'), false)).toBe('Инструменты');
    expect(titleFor(byId('panel'), true)).toBe('Щиток');
  });

  it('marks the sections whose first-visit hint the tour already covers', () => {
    expect(ALL.filter(s => s.hint).map(s => [s.id, s.hint])).toEqual([['estimate', 'estimate'], ['me', 'library']]);
  });
});

describe('what is new', () => {
  it('shows only the sections with news', () => {
    expect(FRESH.map(s => s.id)).toEqual(['groups', 'panel', 'estimate', 'work', 'tools', 'me']);
    for (const s of FRESH) expect(factsFor(s, TOUR_MODE.FRESH, true)).toEqual(s.news);
    expect(stepsFor(ALL, TOUR_MODE.FULL, true)).toEqual(ALL);
  });

  it('does not promise an account where there is no sign-in', () => {
    for (const mode of [TOUR_MODE.FULL, TOUR_MODE.FRESH]) {
      const names = (account: boolean) => stepsFor(ALL, mode, account).flatMap(s => factsFor(s, mode, account)).map(f => f.name);
      expect(names(true)).toContain('Аккаунт');
      expect(names(false)).not.toContain('Аккаунт');
      expect(names(false)).not.toContain('Короткая ссылка');
      expect(names(false)).not.toContain('Паспорт щитка');
    }
    expect(stepsFor([{ ...byId('me'), news: [{ name: 'Аккаунт', text: 'x', account: true }] }], TOUR_MODE.FRESH, false)).toEqual([]);
  });
});

describe('onboarding progress', () => {
  it('clamps any step index into the tour', () => {
    expect(clampStep(ALL, -5)).toBe(0);
    expect(clampStep(ALL, 2.7)).toBe(2);
    expect(clampStep(ALL, 999)).toBe(ALL.length - 1);
    expect(clampStep(ALL, Number.NaN)).toBe(0);
    expect(clampStep([], 3)).toBe(0);
  });

  it('estimates at least one minute', () => {
    expect(minutesFor(0)).toBe(1);
    expect(minutesFor(12)).toBe(2);
  });
});
