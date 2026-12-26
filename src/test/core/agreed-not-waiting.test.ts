import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { projMoney, projSummary } from '../../core/projlist';
import { snapshot } from '../../core/sent';
import { cur, init, reducer } from '../../store/reducer';
import { DAY, project } from '../integration/flats';

it('stops counting an estimate as waiting for the client once the client has agreed', () => {
  const p = project({});
  const now = Date.now();
  let s = init({ list: [p], cur: p.id });
  s = reducer(s, { t: 'stage', n: 1, at: now, sent: snapshot(calcAll(p.lines, p.cfg, p).rows, now, 5000) });
  const sent = cur(s);
  expect(projSummary([sent], now + DAY).waiting.n).toBe(1);
  s = reducer(s, { t: 'deal', deal: { tier: 'base', drop: [], total: 4800, at: Date.now() } });
  const done = cur(s);
  expect(done.stage).toBe(1);
  expect(projMoney(done)).toMatchObject({ total: 4800, agreed: true });
  expect(projSummary([done], now + DAY).waiting).toEqual({ n: 0, total: 0 });
});
