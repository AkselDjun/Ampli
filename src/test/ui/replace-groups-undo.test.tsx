import { expect, it, vi } from 'vitest';
import { act, render, waitFor, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { currentToast } from '../../ui/toast';
import { KEY } from '../../store/storage';
import type { Project } from '../../core/types';
import { stored } from '../stored';
import { sampleProject } from '../demo';
import { change, click, dlg, wide } from './util';

vi.setConfig({ testTimeout: 60000 });

const seed = (): Project => {
  const p = sampleProject();
  const lines = p.lines.map(l => ({ ...l, meas: { zs: '0.5', ins: '100' }, notes: [{ id: 'n' + l.id, t: 'Проверено', at: 1 }] }));
  const own = { ...p, id: 'own', name: 'Объект', sample: false, lines } as Project;
  localStorage.setItem(KEY, JSON.stringify({ cur: own.id, list: [own] }));
  return own;
};
const saved = () => (stored().list as Project[]).find(p => p.id === 'own') as Project;
const marks = (p: Project) => p.lines.map(l => [l.name, l.meas?.zs, l.notes?.length]);

const undo = async (before: Project) => {
  expect(saved().lines.some(l => l.meas?.zs)).toBe(false);
  expect(currentToast()?.label).toBe('Вернуть');
  act(() => currentToast()?.run?.());
  await waitFor(() => expect(marks(saved())).toEqual(marks(before)));
};

it('возвращает группы с замерами и заметками после «Собрать группы» в «Комнатах»', async () => {
  wide(true);
  const before = seed();
  render(<App />);
  click(document.querySelector('.col-list') as HTMLElement, 'Добавить группу');
  click(document.querySelector('.col-list') as HTMLElement, /\|Из комнат /);
  const d = dlg('Комнаты');
  click(d, 'Кухня');
  click(d, /Собрать группы/);
  click(d, 'Заменить текущие группы?');
  await undo(before);
});

it('возвращает группы с замерами после «Заменить группы» в черновике по описанию', async () => {
  wide(true);
  const before = seed();
  render(<App />);
  click(document.body, /Инструменты/);
  click(document.body, /По фото или описанию/);
  const d = dlg('Черновик по фото или описанию');
  change(within(d).getByLabelText('Коротко о квартире и пожеланиях заказчика'), 'Двушка, индукция');
  click(d, 'Собрать черновик');
  click(d, 'Заменить группы');
  click(d, /^\|?Заменить \d+/);
  await undo(before);
});
