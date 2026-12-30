import { Suspense, useEffect, useRef, useState } from 'react';
import type { Photo, PhotoTag, Trace, WallRef } from '../core/types';
import { TraceSheet } from './parts';
import { toastBack, toastBad } from './toast';
import { PHOTO_LIMIT, PHOTO_TAGS, PHOTO_TAG_LABEL } from '../core/photos';
import { nid } from '../core/ids';
import { photoUrl, putPhoto } from '../store/photos';
import { scalePhoto } from './photoScale';
import { IconCamera, IconTrash } from './Icons';
import { useAccount } from './account';
import { Seg } from './common';
import { Button, IconButton } from './kit';

export function usePhotoUrls(ids: string[]): Record<string, string> {
  const [map, setMap] = useState<Record<string, string>>({});
  const key = ids.join(',');
  useEffect(() => {
    let live = true;
    (key ? key.split(',') : []).forEach(id => {
      photoUrl(id).then(u => {
        if (live) setMap(m => (m[id] === (u ?? '') ? m : { ...m, [id]: u ?? '' }));
      }, () => { if (live) setMap(m => ({ ...m, [id]: '' })); });
    });
    return () => {
      live = false;
    };
  }, [key]);
  return map;
}

export function PhotoStrip({
  photos, line, tags, total, onAdd, onDel, onBack, onNote, onTraces, name
}: {
  photos: Photo[];
  line: string;
  tags: PhotoTag[];
  total: number;
  onAdd: (p: Photo) => void;
  onDel: (id: string) => void;
  onBack: () => void;
  onNote: (id: string, v: string) => void;
  onTraces?: (id: string, traces: Trace[], ref?: WallRef) => void;
  name: string;
}) {
  const account = useAccount();
  const [mark, setMark] = useState<string | null>(null);
  const marking = mark ? photos.find(ph => ph.id === mark) : undefined;
  const [tag, setTag] = useState<PhotoTag>(tags[0]);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const urls = usePhotoUrls(photos.map(p => p.id));
  const full = total >= PHOTO_LIMIT;
  const add = async (f: File) => {
    setBusy(true);
    try {
      const blob = await scalePhoto(f).catch((e: unknown) => {
        toastBad(e instanceof Error && e.message === 'too large' ? 'Фото больше 30 МБ. Выберите снимок поменьше' : 'Не получилось открыть снимок. Выберите фото в формате JPG или PNG');
        return null;
      });
      if (!blob) {
        setBusy(false);
        return;
      }
      const id = nid();
      await putPhoto(id, blob);
      onAdd({ id, tag, line, note: '', at: Date.now() });
    } catch (e) {
      void e;
      toastBad('Не удалось сохранить фото: в браузере не хватает места');
    }
    setBusy(false);
  };
  const del = (id: string) => {
    onDel(id);
    toastBack('Фото удалено', onBack);
  };
  return (
    <div className="photos">
      <div className="photo-add">
        {tags.length > 1 && <Seg name={'ptag-' + name} label="Что на фото" value={tag} items={PHOTO_TAGS.filter(t => tags.includes(t[0]))} onChange={setTag} />}
        <Button variant="tonal" busy={busy} disabled={full} onClick={() => input.current?.click()}>
          <IconCamera />Добавить фото
        </Button>
        {full && <span className="muted">В проекте уже {PHOTO_LIMIT} фото, это предел. Удалите лишние, чтобы добавить новые.</span>}
        <input
          ref={input}
          className="pj-file"
          type="file"
          accept="image/*"
          tabIndex={-1}
          aria-hidden="true"
          data-testid={'photo-input-' + name}
          onChange={e => {
            const f = e.target.files && e.target.files[0];
            const el = e.target;
            if (f) add(f).then(() => { el.value = ''; });
          }}
        />
      </div>
      {photos.length > 0 && (
        <ul className="photo-list">
          {photos.map(ph => (
            <li key={ph.id}>
              <div className="ph-img">
                {urls[ph.id] ? <img src={urls[ph.id]} alt={PHOTO_TAG_LABEL[ph.tag]} /> : <span className="muted">{account ? 'Фото на другом устройстве' : '…'}</span>}
                <span className="ph-tag">{PHOTO_TAG_LABEL[ph.tag]}</span>
                <IconButton className="ph-del" label="Удалить фото" tip="Удалить фото" onClick={() => del(ph.id)}><IconTrash /></IconButton>
              </div>
              <input type="text" maxLength={120} aria-label="Подпись к фото" placeholder="Подпись" value={ph.note} onChange={e => onNote(ph.id, e.target.value)} />
              {ph.tag === 'wall' && onTraces && (
                <Button size="sm" variant="ghost" className="ph-tr" disabled={!urls[ph.id]} onClick={() => setMark(ph.id)}>
                  {ph.traces?.length ? 'Трассы: ' + ph.traces.length : 'Разметить трассы'}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {marking && onTraces && urls[marking.id] && (
        <Suspense fallback={null}>
          <TraceSheet photo={marking} url={urls[marking.id]} onSave={(tr, ref) => onTraces(marking.id, tr, ref)} onClose={() => setMark(null)} />
        </Suspense>
      )}
    </div>
  );
}
