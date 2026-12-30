import { useState } from 'react';
import type { Photo, PhotoTag } from '../../core/types';
import { PHOTO_LIMIT } from '../../core/photos';
import { nid } from '../../core/ids';
import { putPhoto } from '../../store/photos';
import { scalePhoto } from '../photoScale';
import { toastBad } from '../toast';

export const PANEL_AT = 'part@panel';
export const roomAt = (zone: string): string => 'part:' + zone.trim().toLowerCase();

export async function keepShot(f: File, line: string, tag: PhotoTag): Promise<Photo | null> {
  const blob = await scalePhoto(f).catch((e: unknown) => {
    toastBad(e instanceof Error && e.message === 'too large' ? 'Фото больше 30 МБ. Выберите снимок поменьше' : 'Не получилось открыть снимок. Выберите фото JPG или PNG');
    return null;
  });
  if (!blob) return null;
  const id = nid();
  try {
    await putPhoto(id, blob);
  } catch (e) {
    void e;
    toastBad('Не удалось сохранить фото: в браузере не хватает места');
    return null;
  }
  return { id, tag, line, note: '', at: Date.now() };
}

export function useShots(total: number, onAdd: (ph: Photo) => void): { busy: boolean; add: (files: FileList | null, line: string, tag?: PhotoTag) => Promise<void> } {
  const [busy, setBusy] = useState(false);
  const add = async (files: FileList | null, line: string, tag: PhotoTag = 'before') => {
    const list = Array.from(files ?? []);
    if (!list.length) return;
    const room = Math.max(0, PHOTO_LIMIT - total);
    if (list.length > room) toastBad('В проекте не больше ' + PHOTO_LIMIT + ' фото. ' + (room ? 'Добавлены первые ' + room : 'Удалите лишние'));
    setBusy(true);
    for (const f of list.slice(0, room)) {
      const ph = await keepShot(f, line, tag);
      if (ph) onAdd(ph);
    }
    setBusy(false);
  };
  return { busy, add };
}

export const shotCaption = (ph: Photo): string => {
  if (ph.line === PANEL_AT) return 'Щиток';
  const zone = ph.line.replace(/^part:/, '');
  return zone ? zone.charAt(0).toUpperCase() + zone.slice(1) : 'Без помещения';
};
