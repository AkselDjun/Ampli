export const ONBOARDING_KEY = 'ampli-onboarding-v1';
export const ONBOARDING_FRESH_KEY = 'ampli-onboarding-fresh';
export const ONBOARDING_REVISION = '10';

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    return;
  }
};

export function onboardingPending(): boolean {
  return read(ONBOARDING_KEY) !== 'done';
}

export function markOnboardingDone(): void {
  write(ONBOARDING_KEY, 'done');
  markFreshSeen();
}

export function freshPending(): boolean {
  return read(ONBOARDING_KEY) === 'done' && read(ONBOARDING_FRESH_KEY) !== ONBOARDING_REVISION;
}

export function markFreshSeen(): void {
  write(ONBOARDING_FRESH_KEY, ONBOARDING_REVISION);
}

const SECTION_KEY = 'ampli-section-hint-';

export function sectionHintPending(id: string): boolean {
  return read(SECTION_KEY + id) === null;
}

export function markSectionHint(id: string): void {
  write(SECTION_KEY + id, 'shown');
}
