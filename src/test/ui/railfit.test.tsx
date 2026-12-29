import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { fitCols, railCells, railRows } from '../../ui/railfit';
import { PanelPane } from '../../ui/Side';
import { MeasBoard } from '../../ui/MeasBoard';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import type { Device } from '../../core/types';

const dev = (kind: Device['kind'], mod: number, zone?: string): Device => ({ kind, mod, label: '', sub: '', title: '', ...(zone ? { zone } : {}) });

describe('rail fitting', () => {
  it('keeps the real row when it fits and splits it evenly when it does not', () => {
    expect(fitCols(18, 0, 28, 3)).toBe(18);
    expect(fitCols(18, 600, 28, 3)).toBe(18);
    expect(fitCols(18, 276, 28, 3)).toBe(9);
    expect(fitCols(18, 200, 28, 3)).toBe(6);
    expect(fitCols(12, 125, 28, 3)).toBe(4);
    expect(fitCols(12, 10, 28, 3)).toBe(1);
  });
  it('packs tightly in a compact view and keeps RCD blocks together on a real row', () => {
    const devs = [dev('in', 2), dev('uzo', 2, 'A'), dev('mcb', 1, 'A'), dev('mcb', 1, 'A'), dev('mcb', 1, 'A')];
    const real = railCells(devs, 6, 6, 12);
    expect(real.gapBefore).toEqual([0, 4, 0, 0, 0]);
    expect(real.free).toBe(1);
    const compact = railCells(devs, 3, 6, 12);
    expect(compact.gapBefore).toEqual([0, 1, 0, 0, 0]);
    expect(compact.free).toBe(4);
    expect(railCells([], 6, 6, 12)).toEqual({ gapBefore: [], free: 12 });
  });
  it('splits each real row on a narrow screen and does not draw an empty half of a row', () => {
    const devs = [dev('in', 2), dev('uzo', 2, 'A'), dev('mcb', 1, 'A'), dev('mcb', 1, 'A')];
    expect(railRows(devs, 6, 6, 12)).toEqual([{ chunks: [[0, 1, 2, 3]], spare: 0 }, { chunks: [[null, null, null, null, null, null]], spare: 0 }]);
    expect(railRows(devs, 3, 6, 12)).toEqual([{ chunks: [[0], [1, 2], [3]], spare: 0 }, { chunks: [], spare: 6 }]);
    const empty = railRows([dev('in', 2)], 3, 6, 12);
    expect(empty[1]).toEqual({ chunks: [], spare: 6 });
    expect(empty[0]).toEqual({ chunks: [[0, null]], spare: 3 });
  });
});

describe('rail in a narrow container', () => {
  const RO = globalThis.ResizeObserver;
  afterEach(() => {
    globalThis.ResizeObserver = RO;
    vi.restoreAllMocks();
  });
  it('keeps real rows on a phone as a full overview and enlarges one row, while the measuring board wraps', () => {
    const cbs: (() => void)[] = [];
    globalThis.ResizeObserver = class {
      constructor(cb: () => void) { cbs.push(cb); }
      observe() { return undefined; }
      disconnect() { return undefined; }
    } as unknown as typeof ResizeObserver;
    const w = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(290);
    const ls = Array.from({ length: 14 }, (_, i) => mkLine('Группа ' + i, 'light', 5, [['x', 100, 1]]));
    const p = { ...newProject({ cfg: { ...defaultCfg(), prot: 'rcbo' }, lines: ls, sample: false }, 'Тест'), lines: ls };
    const a = calcAll(p.lines, p.cfg);
    const { unmount } = render(<PanelPane a={a} />);
    const rail = document.querySelector('.rail') as HTMLElement;
    expect(rail.dataset.rc).toBe('18');
    expect(rail.style.getPropertyValue('--rc')).toBe('18');
    const rows = [...document.querySelectorAll('.ov-r')] as HTMLElement[];
    expect(rows.length).toBe(Math.round(a.size / 18));
    expect(rail.querySelectorAll('.dr').length).toBe(1);
    expect(rows.filter(r => r.getAttribute('aria-pressed') === 'true').length).toBe(1);
    act(() => rows[1].click());
    expect(document.querySelectorAll('.ov-r')[1].getAttribute('aria-pressed')).toBe('true');
    expect(rows.reduce((n, r) => n + r.querySelectorAll('[data-ov]').length, 0)).toBe(a.devs.length);
    w.mockReturnValue(900);
    act(() => cbs.forEach(cb => cb()));
    expect((document.querySelector('.rail') as HTMLElement).dataset.rc).toBe('18');
    expect(document.querySelectorAll('.ov-r').length).toBe(0);
    expect(document.querySelectorAll('.rail button.dev').length).toBe(a.devs.length);
    unmount();
    w.mockReturnValue(290);
    render(<MeasBoard open a={a} dispatch={vi.fn()} />);
    expect((document.querySelector('.pmb-rail') as HTMLElement).dataset.rc).toBe('6');
    expect(document.querySelectorAll('button.pmb-dev').length).toBe(14);
  });
});
