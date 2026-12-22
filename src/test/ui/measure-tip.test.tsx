import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { MeasBoard } from '../../ui/MeasBoard';
import { calcAll } from '../../core/calc';
import { defaultCfg, mkLine } from '../../core/templates';
import type { Line } from '../../core/types';

const line = (zs: string): Line => ({ ...mkLine('Розетки', 'socket', 18, [['Чайник', 2000, 1]]), meas: { zs } } as Line);
const board = (zs: string) => render(<MeasBoard open a={calcAll([line(zs)], defaultCfg())} dispatch={vi.fn()} />).container;

describe('совет о замере на щитке', () => {
  it('замер в норме, но далеко от расчёта: группа соответствует, под полями совет', () => {
    const d = board('1,4');
    expect(d.querySelector('.pm .pill')?.textContent).toBe('Соответствует');
    expect(d.querySelector('.pm-tip')?.textContent).toMatch(/Замер расходится с расчётом.*контакты/);
  });

  it('замер рядом с расчётом: совета нет', () => {
    expect(board('0,6').querySelector('.pm-tip')).toBeNull();
  });
});
