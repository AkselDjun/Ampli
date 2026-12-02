import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { checksOf } from '../../core/checks';
import { groupNo } from '../../core/format';
import { allocAmps } from '../../core/powerfit';
import { defaultCfg, mkLine } from '../../core/templates';

describe('project checks in the core', () => {
  it('numbers groups as in the list', () => {
    expect(groupNo(0)).toBe('01');
    expect(groupNo(11)).toBe('12');
  });
  it('names short circuit problems with list numbers', () => {
    const a = calcAll([mkLine('Розетки', 'socket', 0, [['Чайник', 2000, 1]])], defaultCfg());
    const kz = checksOf(a).find(x => x.t.startsWith('Короткое замыкание не проверено'));
    expect(kz?.t).toContain('для 01:');
  });
  it('compares the incomer with the allocated power current from the power advisor', () => {
    const a = calcAll([mkLine('Плита', 'power', 10, [['Плита', 9000, 1]])], { ...defaultCfg(), alloc: 5 });
    const over = checksOf(a).find(x => x.t.includes('больше тока выделенной мощности'));
    if (over) expect(over.t).toContain(String(Math.round(allocAmps(a))) + ' А');
    expect(allocAmps(a)).toBeCloseTo(5000 / 230, 6);
  });
});
