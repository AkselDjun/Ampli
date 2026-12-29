import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { PanelViews } from '../../ui/PanelViews';
import { calcAll } from '../../core/calc';
import { houseSample } from '../../core/houseSample';
import { moveCheck } from '../../core/panelcard';

const p = houseSample();
const a = calcAll(p.lines, p.cfg);

const show = (sel: string | null = null) => {
  const onPick = vi.fn();
  render(<PanelViews a={a} sel={sel} hot={null} onHot={vi.fn()} onPick={onPick} onOpen={vi.fn()} onMove={vi.fn()} check={(id, to, zone) => moveCheck(p, a, '', id, to, zone)} onFeed={vi.fn()} onBalance={vi.fn()} />);
  return onPick;
};

describe('panel views', () => {
  it('lights only the circuit of the chosen breaker in the wiring view until the switch is off', () => {
    show(a.rows[0].l.id);
    fireEvent.click(screen.getByRole('radio', { name: 'Монтаж' }));
    const at = a.devs.findIndex(d => d.lid === a.rows[0].l.id);
    const dev = (i: number) => document.querySelector('.mnt [data-dev="' + i + '"]')?.getAttribute('class') ?? '';
    const other = a.devs.findIndex(d => d.lid && d.lid !== a.rows[0].l.id);
    expect(dev(at)).toContain('ps-new');
    expect(dev(a.devs.findIndex(d => d.kind === 'in'))).not.toContain('ps-');
    expect(dev(other)).toContain('ps-done');
    fireEvent.click(screen.getByRole('button', { name: 'Выделить цепь' }));
    expect(dev(other)).not.toContain('ps-');
  });

  it('picks devices from the drawing of the wiring and of the single-line diagram', () => {
    const onPick = show();
    const at = a.devs.findIndex(d => d.lid);
    fireEvent.click(screen.getByRole('radio', { name: 'Монтаж' }));
    fireEvent.click(document.querySelector('.mnt [data-dev="' + at + '"] rect') as Element);
    expect(onPick).toHaveBeenLastCalledWith(a.devs[at].lid);
    fireEvent.click(screen.getByRole('radio', { name: 'Схема' }));
    fireEvent.click(document.querySelector('.schem [data-dev="' + a.devs.findIndex(d => d.kind === 'in') + '"] text') as Element);
    expect(within(screen.getByRole('region', { name: 'Табло щитка' })).getByRole('region', { name: 'Вводной автомат' })).toBeInTheDocument();
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it('names control devices that the single-line diagram does not draw', () => {
    show();
    fireEvent.click(screen.getByRole('radio', { name: 'Схема' }));
    const hidden = a.devs.filter(d => d.kind === 'prio').length;
    expect(hidden).toBeGreaterThan(0);
    expect(document.querySelectorAll('.pv-hid button').length).toBeGreaterThanOrEqual(hidden);
  });

  it('clears the search with Escape and picks the first hit with Enter', () => {
    const onPick = show();
    const box = screen.getByRole('searchbox', { name: 'Найти линию или аппарат' });
    fireEvent.change(box, { target: { value: '01' } });
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(box).toHaveValue('');
    fireEvent.change(box, { target: { value: '01' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(onPick).toHaveBeenCalledWith(a.rows[0].l.id);
    expect(box).toHaveValue('');
  });
});
