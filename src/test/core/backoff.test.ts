import { describe, expect, it } from 'vitest';
import { backoffMs } from '../../core/backoff';

describe('pause between retries', () => {
  it('doubles up to the ceiling', () => {
    expect([1, 2, 3, 4, 5, 6].map(n => backoffMs(n, 15_000, 300_000, () => 1))).toEqual([15_000, 30_000, 60_000, 120_000, 240_000, 300_000]);
  });

  it('spreads devices apart but never waits longer than the ceiling', () => {
    expect(backoffMs(3, 1000, 60_000, () => 0)).toBe(3000);
    expect(backoffMs(50, 1000, 60_000, () => 1)).toBe(60_000);
  });
});
