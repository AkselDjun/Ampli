import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { App } from '../../ui/App';
import { newProject, sampleProject } from '../../core/project';
import { sample } from '../../core/templates';
import type { Project } from '../../core/types';
import { readProjects, REVISION_KEY, writeProjects } from '../../store/storage';
import { flushSaves } from '../stored';
import { byLabel, change, toastText } from './util';

vi.setConfig({ testTimeout: 60000 });

const settle = () => act(async () => { await new Promise(r => setTimeout(r, 150)); });
const otherTabWrites = async (p: Project) => {
  localStorage.setItem(REVISION_KEY, 'other-tab:1');
  await writeProjects([p], []);
};
const header = () => document.querySelector('header') as HTMLElement;

describe('две вкладки, открытые на пустом устройстве', () => {
  it('нетронутый пример уступает записи другой вкладки без предупреждения о конфликте', async () => {
    const other = sampleProject();
    render(<App />);
    await otherTabWrites(other);
    await settle();
    expect(header().textContent).not.toContain('Конфликт вкладок');
    expect(toastText()).not.toContain('другой вкладке');
    expect((await readProjects()).map(x => x.id)).toEqual([other.id]);

    fireEvent.click(document.querySelector('.col-list .row') as HTMLElement);
    change(byLabel(document, 'Название группы'), 'Правка после старта');
    flushSaves();
    await waitFor(async () => expect((await readProjects())[0].lines[0].name).toBe('Правка после старта'));
    expect(await readProjects()).toHaveLength(1);
    expect(header().textContent).not.toContain('Конфликт вкладок');
  });

  it('проект, созданный в другой вкладке, открывается вместо примера', async () => {
    const other = newProject({ ...sample(), sample: false }, 'Дом Ивановых');
    render(<App />);
    await otherTabWrites(other);
    await settle();
    expect(header().textContent).toContain('Дом Ивановых');
    expect(header().textContent).not.toContain('Конфликт вкладок');
  });

  it('правка в этой вкладке по-прежнему даёт предупреждение', async () => {
    render(<App />);
    await settle();
    fireEvent.click(document.querySelector('.col-list .row') as HTMLElement);
    change(byLabel(document, 'Название группы'), 'Моя правка');
    localStorage.setItem(REVISION_KEY, 'other-tab:2');
    flushSaves();
    await waitFor(() => expect(header().textContent).toContain('Конфликт вкладок'));
  });
});
