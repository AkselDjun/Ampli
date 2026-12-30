import type { Photo, PhotoTag } from '../../core/types';
import { PHOTO_LIMIT } from '../../core/photos';
import type { Part, PartPoint } from '../../core/partdata';
import { usePhotoUrls } from '../PhotoStrip';
import { IconCamera, IconClose } from '../Icons';
import { ACT } from './bits';
import { KIND } from './kinds';
import { ShotButton } from './ShotButton';
import '../../styles/part.css';

export function ShotRow({ title, photos, busy, full, testId, onShot, onDrop }: { title: string; photos: readonly Photo[]; busy: boolean; full: boolean; testId: string; onShot: (f: FileList | null) => Promise<void>; onDrop: (id: string) => void }) {
  const urls = usePhotoUrls(photos.map(x => x.id));
  return (
    <div className="ps-shot" role="group" aria-label={'Фото: ' + title}>
      <b>{title}</b>
      <div className="pw-shots">
        {photos.map((ph, i) => (
          <span key={ph.id} className="ps-th">
            {urls[ph.id] ? <img src={urls[ph.id]} alt={title + ', фото ' + (i + 1)} /> : <span className="ps-no" role="img" aria-label="Фото загружается или не найдено" />}
            <button type="button" aria-label={'Удалить фото ' + (i + 1) + ': ' + title} onClick={() => onDrop(ph.id)}><IconClose /></button>
          </span>
        ))}
        <ShotButton className="btn" busy={busy} disabled={full} multiple testId={testId} onFiles={onShot}><IconCamera />{photos.length ? 'Ещё' : 'Снять'}</ShotButton>
      </div>
      {full && <small className="muted">В проекте уже {PHOTO_LIMIT} фото. Удалите лишние.</small>}
    </div>
  );
}

export function PlacePhotos({ p, photos, points }: { p: Part; photos: readonly Photo[]; points: readonly string[] }) {
  const pts = p.points.filter(q => points.includes(q.id) && q.photo && q.x !== undefined && q.y !== undefined);
  const list = photos.filter(ph => pts.some(q => q.photo === ph.id));
  const urls = usePhotoUrls(list.map(x => x.id));
  const name = (q: PartPoint): string => KIND[q.k].one + ', ' + ACT[q.act].name.toLowerCase();
  if (!list.length) return null;
  return (
    <div className="ps-places">
      {list.map(ph => (urls[ph.id] ? (
        <div key={ph.id} className="pw-shot">
          <img src={urls[ph.id]} alt={'Где работаем: ' + pts.filter(q => q.photo === ph.id).map(name).join('; ')} />
          {pts.filter(q => q.photo === ph.id).map(q => <span key={q.id} className="pw-pt ps-pt" aria-hidden="true" data-act={q.act} style={{ left: (q.x ?? 500) / 10 + '%', top: (q.y ?? 500) / 10 + '%' }}>{ACT[q.act].sign}</span>)}
        </div>
      ) : null))}
    </div>
  );
}

export const shotsOf = (photos: readonly Photo[], line: string, tag: PhotoTag): Photo[] => photos.filter(x => x.line === line && x.tag === tag);
