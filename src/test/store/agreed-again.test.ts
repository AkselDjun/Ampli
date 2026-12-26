import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cabPay, cabinetOf } from '../../core/cabinet';
import { baseTotal, makeOrder } from '../../core/changes';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import type { Action } from '../../store/reducer';
import { init, reducer } from '../../store/reducer';

const T = Date.parse('2026-12-01T09:00:00Z');
const HOUR = 3600_000;

beforeEach(() => { vi.useFakeTimers({ now: T, toFake: ['Date'] }); });
afterEach(() => { vi.useRealTimers(); });

it('после записанных изменений заказчик согласовал смету заново, оплата и карточка изменений берут новую сумму', () => {
  const p = newProject({ ...sample(), sample: false }, 'Дом Анны');
  const run = (list: Action[], from = init({ list: [p], cur: p.id })) => list.reduce(reducer, from);
  let s = run([{ t: 'stage', n: 1, sent: { at: T, lines: [], total: 1500 } }, { t: 'deal', deal: { tier: 'base', drop: [], total: 1500, at: T + HOUR } }]);
  vi.setSystemTime(T + 2 * HOUR);
  s = run([{ t: 'orderAdd', total: 1700 }, { t: 'orderOk', n: 1, at: T + 3 * HOUR }], s);
  expect(cabPay(1700, cabinetOf(s.list[0], '', []))).toMatchObject({ total: 1700, agreed: 1700 });
  s = run([{ t: 'dealClear' }, { t: 'deal', deal: { tier: 'base', drop: [], total: 1650, at: T + 5 * HOUR } }], s);
  const q = s.list[0];
  expect(q.deal?.total).toBe(1650);
  expect({ pay: cabPay(1650, cabinetOf(q, '', [])).total, base: baseTotal(q), next: makeOrder(q, [], 1650, T + 6 * HOUR).base }).toEqual({ pay: 1650, base: 1650, next: 1650 });
});
