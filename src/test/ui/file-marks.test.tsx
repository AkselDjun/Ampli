import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { App } from '../../ui/App';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { blank, mkLine } from '../../core/templates';
import { changedIds, removedSince, snapshot } from '../../core/sent';
import { callSetLine } from '../../core/svcdata';
import { setWalkPoint, walkPoints, walkStats } from '../../core/walk';
import type { Project } from '../../core/types';
import { KEY } from '../../store/storage';
import { reducer } from '../../store/reducer';
import { saveProjectFile } from '../../ui/projectFile';
import { storedProjects } from '../stored';
import { dlg, openProjects, toastText } from './util';

vi.setConfig({ testTimeout: 60000 });

const site = (): Project => {
  const base = newProject({ ...blank(), lines: [mkLine('Розетки кухни', 'socket', 12, [['Чайник', 2000, 1]]), mkLine('Свет', 'light', 9, [['Люстра', 60, 1]])] }, 'Объект');
  const { rows, c } = calcAll(base.lines, base.cfg, base);
  const first = walkPoints(base.lines)[0];
  return { ...base, stage: 2, sent: snapshot(rows, Date.now(), 1500, { c, work: base.work }), walk: setWalkPoint(undefined, first.key, 'move', 'к окну'), call: callSetLine(undefined, base.lines[0].id, 'm', 'trip') };
};

const links = (p: Project) => {
  const { rows } = calcAll(p.lines, p.cfg, p);
  const ids = changedIds(p.sent, rows);
  return {
    changed: rows.filter(r => ids.has(r.l.id)).map(r => r.l.name),
    removed: removedSince(p.sent, rows),
    walked: walkStats(p.walk, walkPoints(p.lines)).done,
    tripped: p.lines.filter(l => p.call?.lines?.[l.id]?.m === 'trip').map(l => l.name)
  };
};

const KEPT = { changed: [], removed: [], walked: 1, tripped: ['Розетки кухни'] };

describe('отметки групп вместе с проектом', () => {
  it('файл проекта сохраняет снимок сметы, черновой обход и поиск неисправности у своих групп', async () => {
    const p = site();
    expect(links(p)).toEqual(KEPT);
    const made = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    saveProjectFile(p);
    const file = new File([made.mock.calls[0][0] as Blob], 'ampli.json', { type: 'application/json' });
    const other = newProject(blank(), 'Другой');
    localStorage.setItem(KEY, JSON.stringify({ cur: other.id, list: [other] }));
    render(<App />);
    await act(async () => { await new Promise(r => setTimeout(r, 40)); });
    openProjects();
    fireEvent.drop(dlg('Проекты').querySelector('.pjh') as HTMLElement, { dataTransfer: { types: ['Files'], files: [file] } });
    await waitFor(() => expect(toastText()).toMatch(/^Добавлено проектов: 1\. Открыт «.+»$/));
    expect(links((await storedProjects()).find(x => x.name === 'Объект') as Project)).toEqual(KEPT);
  });

  it('копия проекта сохраняет снимок сметы, черновой обход и поиск неисправности у своих групп', () => {
    const p = site();
    const s = reducer({ cur: p.id, list: [p], sel: null }, { t: 'dupProject', id: p.id });
    expect(links(s.list[1])).toEqual(KEPT);
  });
});
