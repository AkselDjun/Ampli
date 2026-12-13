import { describe, expect, it } from 'vitest';
import { actsForStage, localDay } from '../../core/acts';

const at = new Date(2026, 11, 13, 23, 30).getTime();

describe('localDay', () => {
  it('gives the local calendar day', () => {
    expect(localDay(at)).toBe('2026-12-13');
  });
});

describe('actsForStage', () => {
  it('sets the start date when work begins', () => {
    expect(actsForStage(undefined, 0, 2, at)).toEqual({ start: '2026-12-13', end: '', warranty: 12 });
  });
  it('sets the end date on acceptance', () => {
    const a = { start: '2026-12-01', end: '', warranty: 24 };
    expect(actsForStage(a, 2, 3, at)).toEqual({ start: '2026-12-01', end: '2026-12-13', warranty: 24 });
  });
  it('fills both dates when jumping straight to the handover', () => {
    expect(actsForStage(undefined, 0, 4, at)).toMatchObject({ start: '2026-12-13', end: '2026-12-13' });
  });
  it('keeps dates the electrician entered', () => {
    const a = { start: '2026-11-20', end: '2026-11-30', warranty: 12 };
    expect(actsForStage(a, 0, 4, at)).toBe(a);
  });
  it('changes nothing when going back or staying', () => {
    expect(actsForStage(undefined, 3, 2, at)).toBeUndefined();
    expect(actsForStage(undefined, 2, 2, at)).toBeUndefined();
    expect(actsForStage(undefined, 0, 1, at)).toBeUndefined();
  });
  it('does not fill a start date when work is already past that stage', () => {
    expect(actsForStage(undefined, 2, 3, at)).toEqual({ start: '', end: '2026-12-13', warranty: 12 });
  });
});
