import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { KEY } from '../../store/storage';
import { sampleProject } from '../../core/project';
import type { Project } from '../../core/types';
import { stored } from '../stored';
import { cardGo, click, dlg, openDrawer, openProjects, wide } from './util';

vi.setConfig({ testTimeout: 60000 });

const seed = () => {
  const own = (id: string, name: string, n: number): Project => {
    const p = sampleProject();
    return { ...p, id, name, sample: false, lines: p.lines.slice(0, n) };
  };
  const list = [own('first', 'Первый объект', 4), own('second', 'Второй объект', 2)];
  localStorage.setItem(KEY, JSON.stringify({ cur: 'first', list }));
};

const saved = (id: string) => (stored().list as Project[]).find(p => p.id === id) as Project;

const clearFirst = () => {
  openProjects();
  const d = dlg('Проекты');
  cardGo(d, 'Заменить группы…');
  click(d, 'Начать с нуля');
  click(d, 'Удалить группы и смету?');
};

const undo = () => fireEvent.click(within(document.querySelector('.toast') as HTMLElement).getByRole('button', { name: 'Отменить' }));

describe('отмена очистки проекта', () => {
  it('возвращает группы, пока открыт тот же проект', async () => {
    wide(true);
    seed();
    render(<App />);
    clearFirst();
    undo();
    await waitFor(() => expect(saved('first').lines).toHaveLength(4));
  });

  it('не меняет другой проект, если его открыли до нажатия «Отменить»', async () => {
    wide(true);
    seed();
    render(<App />);
    clearFirst();
    fireEvent.click(within(openDrawer()).getByRole('button', { name: /Второй объект/ }));
    expect(screen.getAllByText('Второй объект').length).toBeGreaterThan(0);
    const button = document.querySelector('.toast')?.querySelector('button');
    if (button?.textContent === 'Отменить') fireEvent.click(button);
    await waitFor(() => expect(saved('second')).toBeTruthy());
    expect({ name: saved('second')?.name, groups: saved('second')?.lines.length }).toEqual({ name: 'Второй объект', groups: 2 });
  });
});
