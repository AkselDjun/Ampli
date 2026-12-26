import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { defaultCfg, mkLine } from '../../core/templates';

it('заданный автомат меньше тока группы остаётся нарушением и на длинной линии (Iрасч ≤ In)', () => {
  const at = (len: number) => {
    const l = { ...mkLine('Плита', 'power', len, [['Электроплита', 7000, 1]]), dev: { In: 25 } };
    const r = calcAll([l], { ...defaultCfg(), ko: 1 }).rows[0].r;
    expect(r.I).toBeGreaterThan(30);
    expect(r.In).toBe(25);
    expect(r.notes.join(' ')).toContain('меньше тока группы');
    return r.status;
  };
  expect(at(10)).toBe('bad');
  expect(at(40)).toBe('bad');
});
