import { expect, it } from 'vitest';
import { freshCloud } from '../../core/cloudtypes';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import type { Project } from '../../core/types';
import { dropShelf, getShelf, putShelf, shelved } from '../../store/shelf';

const make = (id: string, updated: number): Project => ({ ...newProject(blank(), id), id, updated, sample: false });

it('keeps the projects of each account apart and the newest version of each', async () => {
  expect(await getShelf('u1')).toBeNull();
  await putShelf('u1', { state: freshCloud('u1'), list: [make('a', 5)] });
  await putShelf('u1', { state: null, list: [make('a', 4), make('b', 1)] });
  await putShelf('u2', { state: null, list: [make('c', 1)] });
  const one = await getShelf('u1');
  expect(one?.state).toEqual(freshCloud('u1'));
  expect(one?.list.map(p => [p.id, p.updated])).toEqual([['a', 5], ['b', 1]]);
  expect((await shelved()).map(p => p.id).sort()).toEqual(['a', 'b', 'c']);
  await dropShelf('u1');
  expect(await getShelf('u1')).toBeNull();
  expect((await shelved()).map(p => p.id)).toEqual(['c']);
});
