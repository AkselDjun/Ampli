import { useEffect, useState } from 'react';
import { photoUrl } from '../../store/photos';

export interface PlanPicture {
  url?: string;
  lost: boolean;
}

export function usePlanImage(id: string | undefined): PlanPicture {
  const [got, setGot] = useState<{ id: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    photoUrl(id).then(url => { if (live) setGot({ id, url }); }, () => { if (live) setGot({ id, url: null }); });
    return () => {
      live = false;
    };
  }, [id]);
  const mine = id && got?.id === id ? got : null;
  return { ...(mine?.url ? { url: mine.url } : {}), lost: !!mine && !mine.url };
}
