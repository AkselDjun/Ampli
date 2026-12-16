import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '../../ui/App';
import { HOUSE_SAMPLE_NAME, newProject } from '../../core/project';
import { blank } from '../../core/templates';
import { KEY } from '../../store/storage';
import type { Project } from '../../core/types';
import { click, dlg, wide } from './util';
import { stored, storedProjects } from '../stored';

vi.setConfig({ testTimeout: 60000 });

const openProjects = () => {
  fireEvent.click(screen.getAllByRole('button', { name: /Проекты/ })[0]);
  return dlg('Проекты');
};

const houses = async (): Promise<Project[]> => (await storedProjects()).filter(x => x.name === HOUSE_SAMPLE_NAME);
const current = (): Project => stored().list[0];

describe('пример частного дома', () => {
  it('открывается отдельным проектом из окна «Проекты» и не дублируется', async () => {
    wide(true);
    render(<App />);
    const pj = openProjects();
    click(pj, 'Файл и примеры');
    click(pj, /Открыть пример частного дома/);
    await waitFor(() => expect(current().name).toBe(HOUSE_SAMPLE_NAME));
    expect(current().sample).toBe(true);
    expect(stored().order.length).toBe(2);
    await waitFor(() => expect(document.querySelector('.sample')?.textContent).toContain('Пример частного дома'));
    await waitFor(() => expect(document.querySelector('.cp-steps [aria-current="step"]')?.textContent).toBe('Приёмка'));
    expect(Array.from(document.querySelectorAll('.rows .zone-h b')).map(b => b.textContent)).toEqual(expect.arrayContaining(['Комнаты', 'Кухня', 'Ванная', 'Котельная', 'Гараж', 'Улица']));
    const pj2 = openProjects();
    click(pj2, 'Файл и примеры');
    click(pj2, /Открыть пример частного дома/);
    await waitFor(() => expect(document.querySelector('.sample')?.textContent).toContain('Пример частного дома'));
    expect((await houses()).length).toBe(1);
    expect(stored().order.length).toBe(2);
  });

  it('предлагается в пустом проекте рядом с примером квартиры', async () => {
    wide(true);
    const p = newProject(blank(), 'Пустой');
    localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
    render(<App />);
    click(document.querySelector('.col-list') as HTMLElement, 'Открыть пример частного дома');
    await waitFor(() => expect(current().name).toBe(HOUSE_SAMPLE_NAME));
    expect(stored().order.length).toBe(2);
    expect(stored().order[0]).toBe(p.id);
  });
});
