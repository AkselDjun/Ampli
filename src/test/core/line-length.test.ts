import { describe, expect, it } from 'vitest';
import { calcLine, cfgN } from '../../core/calc';
import { defaultCfg, mkLine } from '../../core/templates';
import type { Line } from '../../core/types';

const run = (l: Line) => calcLine(l, cfgN({ ...defaultCfg(), prot: 'rcbo' }));
const line = (len: string | number): Line => ({ ...mkLine('Розетки', 'socket', 10, [['Чайник', 2000, 1]]), len } as Line);

describe('длина группы не указана', () => {
  it.each(['', 0, '0'])('группа с приборами и длиной %j получает замечание, а не «Норма»: без длины не посчитать потерю напряжения по СН 4.04.01-2019 и петлю фаза-нуль', len => {
    const r = run(line(len));
    expect(r.status).toBe('warn');
    expect(r.notes.join(' ')).toMatch(/Длина линии не указана/);
  });

  it('группа с длиной 10 м остаётся без этого замечания', () => {
    const r = run(line(10));
    expect(r.notes.join(' ')).not.toMatch(/Длина линии не указана/);
  });
});
