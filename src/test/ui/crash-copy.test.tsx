import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import type { Project } from '../../core/types';
import { validateBackup } from '../../store/backup';
import { getPhoto, putPhotos } from '../../store/photos';
import { readProjects, writeProjects } from '../../store/storage';
import { Boundary } from '../../ui/Boundary';

const files: Blob[] = [];
const Broken = () => { throw new Error('broken project'); };
const start = newProject({ ...sample(), sample: false }, 'Дом Ивановых');
const project: Project = { ...start, photos: [{ id: 'ph1', tag: 'wall', line: start.lines[0].id, note: '', at: 1 }] };

beforeEach(async () => {
  files.length = 0;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(URL, 'createObjectURL').mockImplementation(b => {
    files.push(b as Blob);
    return 'blob:x';
  });
  await putPhotos(new Map([['ph1', new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' })]]));
  await writeProjects([project], [], true);
  render(<Boundary><Broken /></Boundary>);
});
afterEach(() => vi.restoreAllMocks());

it('копия с экрана сбоя содержит проект с фото и открывается как резервная копия', async () => {
  expect(await getPhoto('ph1')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Скачать резервную копию' }));
  await waitFor(() => expect(files).toHaveLength(1));
  const data = JSON.parse(await files[0].text()) as { list: Project[] };
  expect(data.list.map(p => p.name)).toEqual(['Дом Ивановых']);
  expect([...validateBackup(data).keys()]).toEqual(['ph1']);
});

it('«Скачать копию и начать заново» скачивает копию и в браузере без выбора места для файла', async () => {
  expect('showSaveFilePicker' in window).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Скачать копию и начать заново' }));
  await screen.findByRole('status');
  expect(files).toHaveLength(1);
});

it('без сохранённой копии проекты не удаляются', async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Скачать копию и начать заново' }));
  await screen.findByRole('status');
  expect((await readProjects()).map(p => p.name)).toContain('Дом Ивановых');
});
