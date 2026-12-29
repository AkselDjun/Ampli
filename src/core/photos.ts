import type { Line, Photo, PhotoTag } from './types';
import { docNo, lineNos } from './boards';
import { normRef, normTraces } from './traces';
import type { SitePlan } from './planpoints';
import type { Part } from './partdata';
import { planImages } from './planpoints';

export const PHOTO_TAGS: [PhotoTag, string][] = [
  ['before', 'До'],
  ['after', 'После'],
  ['plate', 'Шильдик'],
  ['meas', 'Замер'],
  ['wall', 'Стена']
];

export const PHOTO_TAG_LABEL: Record<PhotoTag, string> = {
  before: 'До',
  after: 'После',
  plate: 'Шильдик',
  meas: 'Замер',
  wall: 'Стена',
  old: 'Осмотр'
};

export const PHOTO_LIMIT = 40;

export function normPhotos(x: unknown): Photo[] {
  if (!Array.isArray(x)) return [];
  const out: Photo[] = [];
  for (const o of x as Partial<Photo>[]) {
    if (!o || typeof o.id !== 'string' || !o.id || !(o.tag && o.tag in PHOTO_TAG_LABEL) || typeof o.line !== 'string' || !o.line) continue;
    const traces = o.tag === 'wall' ? normTraces(o.traces) : [];
    const ref = o.tag === 'wall' ? normRef(o.ref) : undefined;
    out.push({ id: o.id, tag: o.tag, line: o.line as string, note: String(o.note ?? '').slice(0, 120), at: Number(o.at) || 0, ...(traces.length ? { traces } : {}), ...(ref ? { ref } : {}) });
    if (out.length >= PHOTO_LIMIT) break;
  }
  return out;
}

export const groupPhotos = (list: Photo[] | undefined): Photo[] => (list ?? []).filter(ph => ph.tag !== 'old');

export function photoCaption(ph: Photo, lines: Line[]): string {
  if (ph.tag === 'old') return PHOTO_TAG_LABEL.old + (ph.note ? ' · ' + ph.note : '');
  const i = lines.findIndex(l => l.id === ph.line);
  const where = i >= 0 ? docNo(lineNos(lines)[i]) + ' ' + lines[i].name : 'Группа удалена';
  return where + ' · ' + PHOTO_TAG_LABEL[ph.tag] + (ph.note ? ' · ' + ph.note : '');
}

export function referencedPhotoIds(list: { photos?: Photo[]; plan?: SitePlan }[]): Set<string> {
  const s = new Set<string>();
  list.forEach(p => {
    (p.photos ?? []).forEach(ph => s.add(ph.id));
    planImages(p).forEach(id => s.add(id));
  });
  return s;
}

export function withPhotos<T extends { photos?: Photo[]; plan?: SitePlan; part?: Part }>(p: T, ids: Record<string, string>, keep = false): T {
  const next = (id: string): string | undefined => (Object.prototype.hasOwnProperty.call(ids, id) ? ids[id] : keep ? id : undefined);
  const photos = (p.photos ?? []).flatMap(ph => {
    const id = next(ph.id);
    return id ? [{ ...ph, id }] : [];
  });
  const levels = p.plan?.levels.map(({ img, ...l }) => {
    const id = img ? next(img) : undefined;
    return id ? { ...l, img: id } : l;
  });
  const points = p.part?.points.map(q => {
    if (!q.photo) return q;
    const id = next(q.photo);
    if (id) return { ...q, photo: id };
    const bare = { ...q };
    for (const k of ['photo', 'x', 'y', 'tx', 'ty'] as const) delete bare[k];
    return bare;
  });
  return { ...p, ...(p.photos ? { photos } : {}), ...(p.part && points ? { part: { ...p.part, points } } : {}), ...(p.plan && levels ? { plan: { ...p.plan, levels } } : {}) };
}

export interface ActPhoto {
  ph: Photo;
  room: string;
  group: string;
}

export function actPhotos(photos: Photo[] | undefined, lines: Line[]): ActPhoto[] {
  return (photos ?? [])
    .filter(ph => ph.tag === 'wall' || ph.tag === 'before')
    .map(ph => {
      const i = lines.findIndex(l => l.id === ph.line);
      return { ph, room: i >= 0 ? (lines[i].zone ?? '').trim() : '', group: i >= 0 ? docNo(lineNos(lines)[i]) + ' ' + (lines[i].name || 'Без названия') : '' };
    })
    .sort((x, y) => (x.ph.tag === y.ph.tag ? 0 : x.ph.tag === 'wall' ? -1 : 1) || x.room.localeCompare(y.room, 'ru') || x.ph.at - y.ph.at);
}
