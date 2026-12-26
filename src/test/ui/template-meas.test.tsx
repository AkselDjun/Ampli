import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { App } from '../../ui/App';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { protocolRows } from '../../core/protocol';
import { blank, mkLine } from '../../core/templates';
import { KEY } from '../../store/storage';
import { storedProjects } from '../stored';
import { click, dlg, openProjects, toastText } from './util';

vi.setConfig({ testTimeout: 60000 });

const wait = (ms: number) => act(async () => { await new Promise(r => setTimeout(r, ms)); });

describe('проект из своего шаблона', () => {
  it('начинается без замеров объекта, с которого сохранён шаблон', async () => {
    const line = { ...mkLine('Розетки кухни', 'socket', 12, [['Чайник', 2000, 1]]), meas: { zs: '0,62', ins: '250', leak: '0,3', t: '24' } };
    const was = newProject({ ...blank(), lines: [line] }, 'Сданный объект');
    localStorage.setItem(KEY, JSON.stringify({ cur: was.id, list: [was] }));
    render(<App />);
    await wait(60);
    openProjects();
    fireEvent.click(document.querySelector('[aria-label^="Действия:"]') as HTMLElement);
    click(document, 'Сохранить как шаблон');
    expect(toastText()).toContain('Шаблон сохранён');
    click(dlg('Проекты'), /Новый проект/);
    await waitFor(() => dlg('Новый проект'));
    const np = dlg('Новый проект');
    fireEvent.click(Array.from(np.querySelectorAll('label')).find(l => /^Вручную/.test(l.textContent ?? ''))?.querySelector('input') as HTMLElement);
    fireEvent.click(Array.from(np.querySelectorAll('label')).find(l => /Мой шаблон/.test(l.textContent ?? ''))?.querySelector('input') as HTMLElement);
    fireEvent.change(np.querySelector('input[type="text"]') as HTMLElement, { target: { value: 'Новый объект' } });
    click(np, 'Создать проект');
    await wait(60);
    const p = (await storedProjects()).find(x => x.id !== was.id);
    expect(p?.lines[0].name).toBe('Розетки кухни');
    const rows = protocolRows(calcAll(p?.lines ?? [], p?.cfg ?? was.cfg, p));
    expect(rows.map(r => [r.verdict, r.zs])).toEqual([['none', null]]);
  });
});
