import { expect, it, vi } from 'vitest';
import { render, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { KEY } from '../../store/storage';
import { sampleProject } from '../../core/project';
import { openDrawer } from './util';

vi.setConfig({ testTimeout: 60000 });

it('сданный объект из архива не предлагается в «Других проектах»', () => {
  const own = (id: string, name: string, extra: object = {}) => ({ ...sampleProject(), id, name, sample: false, ...extra });
  localStorage.setItem(KEY, JSON.stringify({ cur: 'now', list: [own('now', 'Новый дом'), own('work', 'Квартира в работе'), own('old', 'Сданная квартира', { stage: 4, archived: Date.now() })] }));
  render(<App />);
  const names = within(openDrawer()).getAllByRole('button').map(b => b.textContent ?? '');
  expect(names.some(n => n.includes('Квартира в работе'))).toBe(true);
  expect(names.filter(n => n.includes('Сданная квартира'))).toEqual([]);
});
