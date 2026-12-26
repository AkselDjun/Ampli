import { expect, it } from 'vitest';
import readme from '../../../README.md?raw';

it('does not promise in README a copying swipe that the product no longer has', () => {
  const swipes = readme.match(/[^.\n]*[Сс]вайп[^.\n]*\./g) ?? [];
  expect(swipes.length).toBeGreaterThan(0);
  expect(swipes.filter(s => /копир/i.test(s))).toEqual([]);
});
