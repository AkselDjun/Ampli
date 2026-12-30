import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { checksOf } from '../../core/checks';
import { houseSample } from '../../core/houseSample';
import { buildSpec } from '../../core/spec';
import { contentFor, sample, type TplKey } from '../../core/templates';
import type { Content } from '../../core/types';

const AT = Date.UTC(2026, 11, 29, 12, 0, 0);

const print = (c: Content): unknown => {
  const a = calcAll(c.lines, c.cfg, { ...c, at: AT });
  return {
    input: [a.inIn, Number(a.P.toFixed(3)), a.modSum, a.size],
    rows: a.rows.map(({ l, r }) => [l.name, r.In, r.S, Number(r.I.toFixed(2)), Number(r.drop.toFixed(3)), Number(r.ik.toFixed(1)), r.status, r.notes.length, r.tips.length].join(' | ')),
    checks: checksOf(a).length,
    spec: buildSpec(a).map(s => JSON.stringify(s))
  };
};

describe('обычные проекты считаются как до частичных работ', () => {
  const cases: [string, () => Content][] = [
    ['пример квартиры', sample],
    ['пример дома', () => houseSample(AT) as unknown as Content],
    ...(['studio', 'k1', 'k2', 'k3', 'house'] as TplKey[]).map((k): [string, () => Content] => [k, () => contentFor(k, true)])
  ];
  it.each(cases)('%s', (_, make) => {
    expect(print(make())).toMatchSnapshot();
  });
});
