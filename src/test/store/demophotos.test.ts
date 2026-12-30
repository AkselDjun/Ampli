import { afterEach, expect, it, vi } from 'vitest';
import { loadDemos } from '../../store/demos';
import { putExamplePhotos } from '../../store/demophotos';
import { getPhoto } from '../../store/photos';
import { OLD_PHOTO, WALL_PHOTO } from '../../core/exampleflat';
import { PANEL_PHOTO } from '../../core/examplepart';

afterEach(() => vi.unstubAllGlobals());

const answer = (ok: boolean) => vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok, status: ok ? 200 : 404, blob: () => Promise.resolve(new Blob(['x'], { type: 'image/webp' })) })));

it('stores the picture of every example that refers to one', async () => {
  answer(true);
  await putExamplePhotos();
  for (const id of [WALL_PHOTO, OLD_PHOTO, PANEL_PHOTO]) expect(await getPhoto(id)).not.toBeNull();
});

it('reports a picture that is missing on the site', async () => {
  answer(false);
  await expect(putExamplePhotos()).rejects.toThrow('404');
});

it('still gives the three examples when the pictures do not load', async () => {
  answer(false);
  expect((await loadDemos()).map(p => p.demo).sort()).toEqual(['flat', 'house', 'part']);
});
