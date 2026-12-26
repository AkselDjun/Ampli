import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { defaultCfg, mkLine } from '../../core/templates';
import type { Line } from '../../core/types';

it('автомат питания не меньше вводного подщитка, либо в питании есть замечание', () => {
  const feed: Line = { ...mkLine('Баня', 'power', 15, []), feed: {} };
  const oven: Line = { ...mkLine('Каменка', 'power', 5, [['Электрокаменка', 10500, 1]]), board: feed.id };
  const a = calcAll([feed, oven], { ...defaultCfg(), ko: 1 });
  const r = a.rows[0].r;
  const sub = a.subs![0].a;
  expect(sub.rows[0].r.In).toBe(50);
  expect(sub.inIn).toBe(80);
  expect(r.In).toBe(63);
  expect(r.status).toBe('warn');
  expect(r.notes.join(' ')).toContain('меньше вводного автомата подщитка C80');
});
