import { useEffect, useRef, useState } from 'react';
import type { PlanLevel } from '../../core/planpoints';
import type { ReadPlan } from '../../core/planread';
import { getPhoto } from '../../store/photos';
import { useStable } from '../hold';
import type { BadShot } from './planLook';
import type { ReadFloor, ReadStep } from './planReader';
import { netReady } from '../ocrCache';
import { isOnline } from '../online';

export type ReadNote =
  | { st: 'run'; step: ReadStep }
  | { st: 'bad'; why: BadShot | 'net' | 'fail' }
  | { st: 'done'; got: Pick<ReadPlan, 'rooms' | 'gaps' | 'doubts'>; scale: boolean; poor?: BadShot };

const canRead = (): boolean => typeof Worker === 'function' && typeof OffscreenCanvas === 'function' && typeof createImageBitmap === 'function' && typeof DecompressionStream === 'function';

export interface PlanReader {
  can: boolean;
  busy: boolean;
  note: ReadNote | null;
  start: (lv: PlanLevel, file?: File) => void;
  stop: () => void;
  settle: (id: string) => void;
  clear: () => void;
}

export function usePlanReader(lv: PlanLevel, onRead: (level: string, got: ReadFloor) => Promise<boolean>): PlanReader {
  const [notes, setNotes] = useState<Record<string, ReadNote>>({});
  const job = useRef<{ id: string; stop: AbortController } | null>(null);
  const put = (id: string, note: ReadNote | null) => setNotes(was => {
    const rest = Object.fromEntries(Object.entries(was).filter(([k]) => k !== id));
    return note ? { ...rest, [id]: note } : rest;
  });
  const done = useStable(onRead);
  useEffect(() => () => job.current?.stop.abort(), []);

  const run = async (id: string, img: string | undefined, file: File | undefined) => {
    job.current?.stop.abort();
    if (job.current) put(job.current.id, null);
    const mine = { id, stop: new AbortController() };
    job.current = mine;
    put(id, { st: 'run', step: 'load' });
    const live = (): boolean => job.current === mine;
    try {
      const blob = (file?.type.startsWith('image/') ? file : null) ?? (img ? await getPhoto(img) : null);
      if (!blob) throw new Error('no image');
      const { readFloor } = await import('./planReader');
      const got = await readFloor(blob, step => { if (live()) put(id, { st: 'run', step }); }, mine.stop.signal);
      if (!live()) return;
      if (!got.rooms.length) put(id, { st: 'bad', why: got.bad ?? 'none' });
      else if (await done(id, got)) put(id, { st: 'done', got: { rooms: got.rooms, gaps: got.gaps, doubts: got.doubts }, scale: !!got.cal, ...(got.bad ? { poor: got.bad } : {}) });
      else put(id, null);
    } catch {
      if (!live()) return;
      const offline = !isOnline() && !(await netReady());
      if (live()) put(id, { st: 'bad', why: offline ? 'net' : 'fail' });
    }
    if (live()) job.current = null;
  };

  const note = notes[lv.id] ?? null;
  return {
    can: canRead(),
    busy: note?.st === 'run',
    note,
    start: (at, file) => { if (canRead()) void run(at.id, at.img, file); },
    stop: () => {
      if (job.current) put(job.current.id, null);
      job.current?.stop.abort();
      job.current = null;
    },
    settle: id => {
      if (note?.st !== 'done') return;
      put(lv.id, { ...note, got: { ...note.got, doubts: Object.fromEntries(Object.entries(note.got.doubts).filter(([k]) => k !== id)) } });
    },
    clear: () => put(lv.id, null)
  };
}
