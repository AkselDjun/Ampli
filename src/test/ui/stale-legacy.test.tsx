import { describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { App } from '../../ui/App';
import { newProject } from '../../core/project';
import type { Photo, Project } from '../../core/types';
import { IDBObjectStore } from 'fake-indexeddb';
import { sample } from '../../core/templates';
import { DELETED_KEY, KEY, readProjects, saveBoot, writeProjects } from '../../store/storage';
import { photoKeys, putPhoto } from '../../store/photos';
import { flushSaves } from '../stored';
import { byLabel, change, toastText } from './util';

vi.setConfig({ testTimeout: 60000 });

const project = (name: string) => newProject({ ...sample(), sample: false }, name);
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 150)); });
const photo = (id: string, line: string): Photo => ({ id, tag: 'wall', line, note: '', at: 1 });
const withPhoto = (p: Project, id: string): Project => ({ ...p, photos: [photo(id, p.lines[0].id)] });
const jpeg = () => new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
const reboot = async () => {
  cleanup();
  render(<App />);
  await settle();
  flushSaves();
  await settle();
};

describe('emergency localStorage copy after a failed IndexedDB write', () => {
  it('is removed after the next successful write and does not roll back later edits', async () => {
    const a = project('Первый');
    const b = project('Второй');
    await writeProjects([a, b], []);
    saveBoot(a, [a.id, b.id]);
    render(<App />);
    await settle();
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => { throw new DOMException('quota', 'QuotaExceededError'); });
    fireEvent.click(document.querySelector('.col-list .row') as HTMLElement);
    change(byLabel(document, 'Название группы'), 'Старое');
    flushSaves();
    await waitFor(() => expect(localStorage.getItem(KEY)).not.toBeNull());
    put.mockRestore();
    change(byLabel(document, 'Название группы'), 'Новое');
    flushSaves();
    await waitFor(async () => expect((await readProjects()).find(x => x.id === a.id)?.lines[0].name).toBe('Новое'));
    await waitFor(() => expect(localStorage.getItem(KEY)).toBeNull());
    await reboot();
    const after = await readProjects();
    expect(after.find(x => x.id === a.id)?.lines[0].name).toBe('Новое');
    expect(after.map(x => x.id).sort()).toEqual([a.id, b.id].sort());
  });

  it('merges a stale copy with newer IndexedDB records instead of clearing the base', async () => {
    const a = project('Первый');
    const later = { ...a, name: 'Первый после сбоя', updated: a.updated + 5000 };
    const fresh = withPhoto(project('Создан после сбоя'), 'ph-fresh');
    await writeProjects([later, fresh], []);
    await putPhoto('ph-fresh', jpeg());
    localStorage.setItem(KEY, JSON.stringify({ cur: a.id, list: [a] }));
    render(<App />);
    await waitFor(() => expect(localStorage.getItem(KEY)).toBeNull());
    flushSaves();
    await settle();
    const after = await readProjects();
    expect(after.find(x => x.id === a.id)?.name).toBe('Первый после сбоя');
    expect(after.some(x => x.id === fresh.id)).toBe(true);
    expect(await photoKeys()).toContain('ph-fresh');
  });

  it('keeps a copy that is newer than IndexedDB and writes it to the base', async () => {
    const a = project('Первый');
    const newer = { ...a, name: 'Правка из копии', updated: a.updated + 5000 };
    const other = project('Второй');
    await writeProjects([a, other], []);
    localStorage.setItem(KEY, JSON.stringify({ cur: a.id, list: [newer] }));
    render(<App />);
    await waitFor(() => expect(localStorage.getItem(KEY)).toBeNull());
    const after = await readProjects();
    expect(after.find(x => x.id === a.id)?.name).toBe('Правка из копии');
    expect(after.some(x => x.id === other.id)).toBe(true);
  });

  it('does not bring back projects deleted after the copy was written', async () => {
    const a = project('Оставить');
    const gone = project('Удалённый');
    await writeProjects([a], []);
    localStorage.setItem(DELETED_KEY, JSON.stringify([gone.id]));
    localStorage.setItem(KEY, JSON.stringify({ cur: a.id, list: [a, gone] }));
    render(<App />);
    await waitFor(() => expect(localStorage.getItem(KEY)).toBeNull());
    flushSaves();
    await settle();
    expect((await readProjects()).map(x => x.id)).toEqual([a.id]);
    expect(document.body.textContent).not.toContain('Удалённый');
  });

  it('respects a write from another tab while the copy is merged', async () => {
    const a = project('Первый');
    await writeProjects([a], []);
    localStorage.setItem(KEY, JSON.stringify({ cur: a.id, list: [{ ...a, name: 'Из копии', updated: a.updated + 5000 }] }));
    localStorage.setItem('ampli-project-revision', 'start');
    render(<App />);
    localStorage.setItem('ampli-project-revision', 'other-tab:1');
    await waitFor(() => expect(toastText()).toContain('другой вкладке'));
    flushSaves();
    await settle();
    expect((await readProjects()).find(x => x.id === a.id)?.name).toBe('Первый');
  });
});

describe('photo cleanup on start', () => {
  it('keeps photos when some project records could not be read', async () => {
    const a = project('Читается');
    await writeProjects([a, { id: 'broken', cfg: null } as unknown as Project], []);
    await putPhoto('ph-unknown', jpeg());
    saveBoot(a, [a.id]);
    render(<App />);
    await settle();
    flushSaves();
    await settle();
    expect(await photoKeys()).toContain('ph-unknown');
  });

  it('still removes orphan photos when every record was read', async () => {
    const a = withPhoto(project('Читается'), 'ph-own');
    await writeProjects([a], []);
    await putPhoto('ph-own', jpeg());
    await putPhoto('ph-orphan', jpeg());
    saveBoot(a, [a.id]);
    render(<App />);
    await waitFor(async () => expect(await photoKeys()).not.toContain('ph-orphan'));
    expect(await photoKeys()).toContain('ph-own');
  });
});
