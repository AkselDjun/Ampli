import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CoilCuts } from '../../ui/CoilCuts';
import { calcAll } from '../../core/calc';
import { sample } from '../../core/templates';
import { defaultCfg } from '../../core/templates';

afterEach(() => vi.unstubAllGlobals());

it('показывает бухты, меняет длину и копирует раскрой', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
  const s = sample();
  render(<CoilCuts a={calcAll(s.lines, s.cfg)} />);
  expect(screen.getByText('1 бухта по 100 м и отрез 21 м')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('50 м'));
  expect(screen.getByText('2 бухты по 50 м и отрез 21 м')).toBeTruthy();
  fireEvent.click(screen.getByText('Скопировать раскрой'));
  await waitFor(() => expect(writeText.mock.calls[0][0]).toContain('2 бухты по 50 м и отрез 21 м'));
});

it('без длин объясняет, что сделать', () => {
  render(<CoilCuts a={calcAll([], defaultCfg())} />);
  expect(screen.getByText(/Укажите длину групп/)).toBeTruthy();
});
