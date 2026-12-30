import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { examples } from '../../core/examples';
import { projSummary } from '../../core/projlist';
import { schedule } from '../../core/schedule';
import { newProject } from '../../core/project';
import { DEMOS_KEY, setBootDemos } from '../../store/demos';
import * as demos from '../../store/demos';
import { oldSamples } from '../../store/autobackup';
import { KEY } from '../../store/storage';
import type { Project } from '../../core/types';
import { sampleProject } from '../demo';
import { storedProjects } from '../stored';
import { click, dlg, openProjects, wide } from './util';

vi.setConfig({ testTimeout: 60000, hookTimeout: 120000 });

let made: Project[] = [];
beforeAll(() => { made = examples(Date.now()); });
beforeEach(() => {
  wide(true);
  vi.spyOn(demos, 'loadDemos').mockImplementation(() => Promise.resolve(made.map(p => ({ ...p }))));
});

const seed = (...list: Project[]) => localStorage.setItem(KEY, JSON.stringify({ cur: list[0].id, list }));
const own = (): Project => ({ ...newProject(sampleProject(), 'Квартира Иванова'), id: 'own', sample: false });
const kinds = async () => (await storedProjects()).map(p => p.demo ?? (p.sample ? 'old' : 'own')).sort();

describe('replacing the old examples on a device', () => {
  beforeEach(() => localStorage.removeItem(DEMOS_KEY));

  it('saves a copy first, then swaps the untouched example and keeps own projects', async () => {
    const mine = own();
    seed(mine, sampleProject());
    render(<App />);
    await waitFor(async () => expect(await kinds()).toEqual(['flat', 'house', 'own', 'part']));
    const copy = await oldSamples();
    expect(JSON.parse(copy?.text ?? '{}').list).toHaveLength(1);
    expect((await storedProjects()).find(p => p.id === 'own')?.lines).toHaveLength(mine.lines.length);
    expect(localStorage.getItem(DEMOS_KEY)).not.toBeNull();
  });

  it('leaves an example the person has edited', async () => {
    const edited = { ...sampleProject(), id: 'edited', sample: false };
    seed(edited);
    render(<App />);
    await waitFor(() => expect(localStorage.getItem(DEMOS_KEY)).not.toBeNull());
    expect(await kinds()).toEqual(['own']);
    expect(await oldSamples()).toBeNull();
  });

  it('completes the set when the first launch was cut short', async () => {
    seed(made[0]);
    render(<App />);
    await waitFor(async () => expect(await kinds()).toEqual(['flat', 'house', 'part']));
    await waitFor(() => expect(localStorage.getItem(DEMOS_KEY)).not.toBeNull(), { timeout: 5000 });
  });

  it('changes nothing when the new examples do not load', async () => {
    vi.mocked(demos.loadDemos).mockRejectedValue(new Error('offline'));
    seed(own(), sampleProject());
    render(<App />);
    await waitFor(async () => expect(await oldSamples()).not.toBeNull());
    await act(() => new Promise(r => setTimeout(r, 50)));
    expect(await kinds()).toEqual(['old', 'own']);
    expect(localStorage.getItem(DEMOS_KEY)).toBeNull();
  });
});

describe('managing the examples', () => {
  const menu = (item: RegExp) => {
    openProjects();
    click(dlg('Проекты'), 'Файл и примеры');
    click(dlg('Проекты'), item);
  };

  it('removes all three with one press and brings them back', async () => {
    seed(own(), ...made);
    render(<App />);
    menu(/Удалить примеры/);
    await waitFor(async () => expect(await kinds()).toEqual(['own']));
    fireEvent.click(within(document.querySelector('.toast') as HTMLElement).getByRole('button', { name: 'Вернуть' }));
    await waitFor(async () => expect(await kinds()).toEqual(['flat', 'house', 'own', 'part']));
  });

  it('creates them again without touching own projects', async () => {
    seed(own());
    render(<App />);
    menu(/Создать примеры/);
    await waitFor(async () => expect(await kinds()).toEqual(['flat', 'house', 'own', 'part']));
  });

  it('says so when the examples cannot be created', async () => {
    vi.mocked(demos.loadDemos).mockRejectedValue(new Error('offline'));
    seed(own());
    render(<App />);
    menu(/Создать примеры/);
    await waitFor(() => expect(document.querySelector('.toast')?.textContent).toContain('Не удалось загрузить примеры'));
    expect(await kinds()).toEqual(['own']);
  });

  it('stays an example after an edit', async () => {
    setBootDemos(() => made);
    render(<App />);
    fireEvent.click(document.querySelectorAll<HTMLElement>('.rows .row')[0]);
    fireEvent.click(await screen.findByRole('button', { name: 'Удалить группу' }));
    await waitFor(async () => expect((await storedProjects()).find(p => p.demo === 'flat')?.lines).toHaveLength(made[0].lines.length - 1));
    expect((await storedProjects()).every(p => p.sample)).toBe(true);
  });
});

it('keeps the examples out of the common sums and dates', () => {
  expect(projSummary(made, Date.now())).toEqual(projSummary([], Date.now()));
  expect(schedule(made, Date.now())).toEqual(schedule([], Date.now()));
});
