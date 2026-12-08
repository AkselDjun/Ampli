import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Disclosure, PickRow, UnitField } from '../../ui/fields';

describe('generic settings parts of the group card', () => {
  it('folds a section behind one row with its summary', () => {
    const onToggle = vi.fn();
    render(<Disclosure title="Аппарат" summary="1P C16" onToggle={onToggle}><p>тело</p></Disclosure>);
    const b = screen.getByRole('button', { name: /Аппарат/ });
    expect(b).toHaveAttribute('aria-expanded', 'false');
    expect(b.textContent).toContain('1P C16');
    expect(screen.getByText('тело').parentElement?.hidden).toBe(true);
    fireEvent.click(b);
    expect(b).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('тело').parentElement?.hidden).toBe(false);
    expect(onToggle).toHaveBeenCalledWith(true);
  });

  it('follows the open state given by the screen', () => {
    const onToggle = vi.fn();
    const { rerender } = render(<Disclosure title="Замеры" open={false} onToggle={onToggle}>x</Disclosure>);
    fireEvent.click(screen.getByRole('button', { name: /Замеры/ }));
    expect(onToggle).toHaveBeenCalledWith(true);
    expect(screen.getByRole('button', { name: /Замеры/ })).toHaveAttribute('aria-expanded', 'false');
    rerender(<Disclosure title="Замеры" open onToggle={onToggle}>x</Disclosure>);
    expect(screen.getByRole('button', { name: /Замеры/ })).toHaveAttribute('aria-expanded', 'true');
  });

  it('offers the picked value as «Авто» and marks it until the user sets one', () => {
    const onChange = vi.fn();
    const { rerender } = render(<PickRow id="k" label="Кривая" value="" auto="C" items={[['B', 'B'], ['C', 'C']]} onChange={onChange} />);
    const sel = screen.getByLabelText('Кривая') as HTMLSelectElement;
    expect(sel.options[0].textContent).toBe('Авто: C');
    expect(sel).toHaveAttribute('data-auto');
    fireEvent.change(sel, { target: { value: 'B' } });
    expect(onChange).toHaveBeenCalledWith('B');
    rerender(<PickRow id="k" label="Кривая" value="B" auto="C" items={[['B', 'B'], ['C', 'C']]} onChange={onChange} />);
    expect(sel).not.toHaveAttribute('data-auto');
  });

  it('shows the unit inside the field and links the error to it', () => {
    render(<UnitField row label="Изоляция" unit="МОм" aria="Замер сопротивления изоляции, МОм" value="0.1" err={{ msg: 'Меньше 0,5 МОм', hard: true }} onChange={vi.fn()} />);
    const input = screen.getByRole('textbox', { name: 'Замер сопротивления изоляции, МОм' });
    expect(input.closest('.fld')).toHaveAttribute('data-sfx', 'МОм');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(document.getElementById(input.getAttribute('aria-describedby') as string)?.textContent).toBe('Меньше 0,5 МОм');
  });
});
