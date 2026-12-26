import { expect, it, vi } from 'vitest';
import { nid } from '../../core/ids';

it('номера после повторного открытия приложения не повторяют прежние', async () => {
  const before = new Set(Array.from({ length: 500 }, nid));
  vi.resetModules();
  const again = await import('../../core/ids');
  expect(again.nid).not.toBe(nid);
  expect(Array.from({ length: 500 }, again.nid).filter(id => before.has(id))).toEqual([]);
});
