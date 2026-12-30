import oldUrl from '../assets/examples/old.webp';
import panelUrl from '../assets/examples/panel.webp';
import wallUrl from '../assets/examples/wall.webp';
import { OLD_PHOTO, WALL_PHOTO } from '../core/exampleflat';
import { PANEL_PHOTO } from '../core/examplepart';
import { putPhotos } from './photos';

const PICTURES: [string, string][] = [[WALL_PHOTO, wallUrl], [OLD_PHOTO, oldUrl], [PANEL_PHOTO, panelUrl]];

const load = async (url: string): Promise<Blob> => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(String(r.status));
  return r.blob();
};

export const putExamplePhotos = async (): Promise<void> =>
  putPhotos(new Map(await Promise.all(PICTURES.map(async ([id, url]): Promise<[string, Blob]> => [id, await load(url)]))));
