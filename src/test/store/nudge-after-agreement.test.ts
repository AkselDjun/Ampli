import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { waitInfo } from '../../core/nudge';
import type { Action, State } from '../../store/reducer';
import { init, reducer } from '../../store/reducer';

const DAY = 86_400_000;
const T = Date.parse('2026-12-01T09:00:00Z');

const start = (): State => {
  const p = newProject({ ...sample(), sample: false }, 'Дом Анны');
  return init({ list: [p], cur: p.id });
};
const run = (s: State, ...list: Action[]): State => list.reduce(reducer, s);
const cur = (s: State) => s.list.find(p => p.id === s.cur) ?? s.list[0];

beforeEach(() => { vi.useFakeTimers({ now: T, toFake: ['Date'] }); });
afterEach(() => { vi.useRealTimers(); });

describe('напоминание после согласования', () => {
  it('смета и изменения согласованы, напоминать не о чем', () => {
    let s = run(start(), { t: 'stage', n: 1, sent: { at: T, lines: [], total: 1500 } }, { t: 'deal', deal: { tier: 'base', drop: [], total: 1500, at: T + DAY } });
    expect(waitInfo(cur(s), T + 5 * DAY)).toBeNull();
    vi.setSystemTime(T + 2 * DAY);
    s = run(s, { t: 'orderAdd', total: 1700 }, { t: 'orderOk', n: 1, at: T + 2 * DAY + 1000 });
    expect(cur(s).orders).toHaveLength(1);
    expect(waitInfo(cur(s), T + 6 * DAY)).toBeNull();
  });

  it('заказчик согласовал раньше, чем мастер отметил смету отправленной', () => {
    const s = run(start(), { t: 'stage', n: 1, sent: { at: T + 7200_000, lines: [], total: 1500 } }, { t: 'deal', deal: { tier: 'base', drop: [], total: 1500, at: T } });
    expect(cur(s).deal?.total).toBe(1500);
    expect(waitInfo(cur(s), T + 5 * DAY)).toBeNull();
  });
});
