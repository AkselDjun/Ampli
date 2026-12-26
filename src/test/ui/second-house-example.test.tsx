import { expect, it } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { App } from '../../ui/App';
import { HOUSE_SAMPLE_NAME, newProject } from '../../core/project';
import { houseSample } from '../../core/houseSample';
import { blank } from '../../core/templates';
import { reducer } from '../../store/reducer';
import type { Project } from '../../core/types';
import type { State } from '../../store/reducer';
import { KEY } from '../../store/storage';
import { stored } from '../stored';
import { click, dlg, openProjects, wide } from './util';

const press = () => {
  openProjects();
  click(dlg('Проекты'), 'Файл и примеры');
  click(dlg('Проекты'), /Открыть пример частного дома/);
};
const opened = () => stored().list[0] as Project;

it('opens the same example again after the first example became an own project', async () => {
  wide(true);
  const p = newProject(blank(), 'Прежний');
  const first = houseSample();
  const changed = reducer({ cur: first.id, list: [first], sel: '' } as unknown as State, { t: 'meta', field: 'client', value: 'Ковалёв А.' }).list[0];
  expect([changed.name, !!changed.sample]).toEqual([HOUSE_SAMPLE_NAME, false]);
  localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p, changed] }));
  render(<App />);
  press();
  await waitFor(() => expect(opened()).toMatchObject({ client: 'Ковалёв А. С.', sample: true }));
  const { id } = opened();
  expect(stored().order).toHaveLength(3);
  press();
  await new Promise(r => setTimeout(r, 600));
  expect(opened().id).toBe(id);
  expect(stored().order).toHaveLength(3);
});
