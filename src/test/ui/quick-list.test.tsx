import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from '../../ui/App';
import { rowNo, wide } from './util';

vi.setConfig({ testTimeout: 60000 });
beforeEach(() => wide(true));

const openList = async () => {
  render(<App />);
  fireEvent.click(rowNo(2));
  fireEvent.click(await screen.findByRole('button', { name: 'Ещё: список, отводы, порядок' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Вставить список текстом' }));
  return screen.getByRole('textbox', { name: 'Список приборов' }) as HTMLTextAreaElement;
};

it('ответ «Добавлено» и невставленный список одной группы не стоят в карточке другой', async () => {
  const box = await openList();
  fireEvent.change(box, { target: { value: 'чайник 2200\nтостер' } });
  fireEvent.click(box.parentElement!.querySelector('button')!);
  expect(screen.getByText(/^Добавлено: 1/)).toBeTruthy();
  expect(box.value).toBe('тостер');
  fireEvent.click(rowNo(3));
  expect(screen.getByRole('textbox', { name: 'Название группы' })).toBeTruthy();
  expect([screen.queryByText(/^Добавлено: 1/)?.textContent ?? '', (screen.queryByRole('textbox', { name: 'Список приборов' }) as HTMLTextAreaElement | null)?.value ?? '']).toEqual(['', '']);
});
