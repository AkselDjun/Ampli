import { describe, expect, it } from 'vitest';
import { ONBOARDING_STEPS } from '../../features/onboarding/steps';
import { copyFor } from '../../features/onboarding/model';

describe('тексты обучения на компьютере', () => {
  it.fails('шаг «Схема А3 и расчёт» не говорит, что «Смета» внизу: на компьютере вкладки в шапке', () => {
    const step = ONBOARDING_STEPS.find(s => s.id === 'report');
    expect(step).toBeDefined();
    expect(copyFor(step!, false).tip ?? '').not.toMatch(/внизу/);
  });
});
