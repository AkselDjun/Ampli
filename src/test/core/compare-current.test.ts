import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { compareRows } from '../../core/compare';
import { fmt } from '../../core/format';
import { houseSample } from '../../core/houseSample';
import { normProject } from '../../core/project';

describe('сравнение вариантов', () => {
  it('ток ввода трёхфазного проекта назван током самой загруженной фазы и показан с десятыми, как на главной', () => {
    const p = normProject(houseSample(Date.UTC(2026, 11, 18)))!;
    const a = calcAll(p.lines, p.cfg);
    const row = compareRows(a, a)[1];
    expect(row.label).toBe('Ток макс. фазы');
    expect(row.now).toBe(fmt(a.Itot, 1) + ' А');
  });
});
