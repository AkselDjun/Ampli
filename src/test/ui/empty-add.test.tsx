import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LineNotes } from '../../ui/LineNotes';

describe('добавление с пустым полем', () => {
  it('говорит, чего не хватает, и ставит курсор в поле', () => {
    const onAdd = vi.fn();
    render(<LineNotes notes={[]} now={0} onAdd={onAdd} onToggle={() => undefined} onDel={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }));
    const field = screen.getByLabelText('Новая заметка');
    expect(screen.getByRole('alert')).toHaveTextContent('Напишите заметку');
    expect(field).toHaveFocus();
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(onAdd).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: 'Розетка к окну' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }));
    expect(onAdd).toHaveBeenCalledWith('Розетка к окну');
  });
});
