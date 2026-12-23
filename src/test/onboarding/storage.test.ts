import { afterEach, describe, expect, it, vi } from 'vitest';
import { ONBOARDING_FRESH_KEY, ONBOARDING_KEY, ONBOARDING_REVISION, freshPending, markFreshSeen, markOnboardingDone, markSectionHint, onboardingPending, sectionHintPending } from '../../features/onboarding/storage';

describe('onboarding storage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is pending until finished once', () => {
    localStorage.removeItem(ONBOARDING_KEY);
    expect(onboardingPending()).toBe(true);
    markOnboardingDone();
    expect(localStorage.getItem(ONBOARDING_KEY)).toBe('done');
    expect(onboardingPending()).toBe(false);
  });

  it('ignores unknown stored values', () => {
    localStorage.setItem(ONBOARDING_KEY, 'yes');
    expect(onboardingPending()).toBe(true);
  });

  it('keeps working when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('blocked'); });
    const blocked = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
      removeItem: () => { throw new Error('blocked'); }
    };
    Object.defineProperty(window, 'localStorage', { value: blocked, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: blocked, configurable: true, writable: true });
    expect(onboardingPending()).toBe(true);
    expect(() => markOnboardingDone()).not.toThrow();
  });

  it('offers the new steps once to those who finished the first tour', () => {
    localStorage.removeItem(ONBOARDING_FRESH_KEY);
    localStorage.removeItem(ONBOARDING_KEY);
    expect(freshPending()).toBe(false);
    localStorage.setItem(ONBOARDING_KEY, 'done');
    expect(freshPending()).toBe(true);
    markFreshSeen();
    expect(localStorage.getItem(ONBOARDING_FRESH_KEY)).toBe(ONBOARDING_REVISION);
    expect(freshPending()).toBe(false);
    localStorage.setItem(ONBOARDING_FRESH_KEY, '1');
    expect(freshPending()).toBe(true);
  });

  it('does not offer the new steps after the current tour', () => {
    localStorage.removeItem(ONBOARDING_FRESH_KEY);
    localStorage.removeItem(ONBOARDING_KEY);
    markOnboardingDone();
    expect(freshPending()).toBe(false);
  });
});

describe('first-visit hints of new sections', () => {
  it('shows each section hint once and keeps the others pending', () => {
    expect(sectionHintPending('walk')).toBe(true);
    markSectionHint('walk');
    expect(sectionHintPending('walk')).toBe(false);
    expect(sectionHintPending('estimate')).toBe(true);
  });
});
