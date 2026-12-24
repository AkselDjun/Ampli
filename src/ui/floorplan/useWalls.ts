import { useEffect, useState } from 'react';
import type { GapKind, PlanLevel, PlanRoom, SitePlan } from '../../core/planpoints';
import { PLAN_GAPS, PLAN_GRID, PLAN_ROOMS, isSimple } from '../../core/planpoints';
import type { Rect } from '../../core/roomplan';
import { GAP_MAX, GAP_MIN, GAP_MM, ROOM_MIN, addGap, addRoom, boxOf, freeName, gapFrom, insideRoom, joinReach, joinRect, mainRect, nearWall, rectAt, reshapeRoom, roomArea, roomAt, wallReach } from '../../core/roomplan';
import { unitMm } from '../../core/floorplan';
import type { Target } from '../../core/planedit';
import { setLevel, tiltLevel } from '../../core/planedit';
import { nid } from '../../core/ids';
import { useStable } from '../hold';
import { toastBad } from '../toast';
import type { PlanImage } from './planImage';
import { imageFail, tiltPlanImage } from './planImage';
import { searchGap, searchRoom, searchSkew } from './wallSearch';

const TILT_MIN = 0.5;
const BLANK_MM = 3000;
const AREA_MIN = 0.3;

const NO_SCALE = 'Сначала задайте масштаб: отметьте на плане отрезок, длину которого знаете';
const LOST = 'Стены здесь не нашлись. Протяните прямоугольник от угла до угла или обведите комнату «По углам»';

const heartOf = (at: number[]): [number, number] => {
  const [l, t, r, b] = mainRect(at);
  return [(l + r) / 2, (t + b) / 2];
};
const covers = (at: number[], lv: PlanLevel): boolean => (lv.rooms ?? []).some(q => insideRoom(at, ...heartOf(q.at)) || insideRoom(q.at, ...heartOf(at)));

export interface Walls {
  busy: boolean;
  joining: boolean;
  setJoining: (on: boolean) => void;
  tilt: number;
  straighten: () => void;
  onRect: (r: Rect) => void;
  onPath: (at: number[]) => boolean;
  onRoom: (x: number, y: number) => void;
  onGap: (k: GapKind, x: number, y: number) => void;
}

export function useWalls({ on, plan, i, image, room, commit, tell, onSel, onScale, onRead }: {
  on: boolean;
  plan: SitePlan | undefined;
  i: number;
  image: boolean;
  room: string;
  commit: (next: SitePlan) => void;
  tell: (text: string) => void;
  onSel: (t: Target) => void;
  onScale: () => void;
  onRead: (img: string, r: PlanRoom) => void;
}): Walls {
  const [busy, setBusy] = useState(false);
  const [join, setJoin] = useState('');
  const [skew, setSkew] = useState<{ id: string; deg: number } | null>(null);
  const lv = plan?.levels[i];
  const mm = lv ? unitMm(lv) : 0;
  const img = image ? lv?.img : undefined;
  const joining = !!room && join === room;
  const fresh = on && !!img && !lv?.rooms;

  useEffect(() => {
    if (!fresh || !img) return;
    let live = true;
    searchSkew(img).then(deg => { if (live) setSkew({ id: img, deg }); }, () => undefined);
    return () => {
      live = false;
    };
  }, [fresh, img]);

  const label = (next: PlanLevel, id: string) => {
    const r = next.rooms?.find(q => q.id === id);
    if (img && r) onRead(img, r);
  };
  const place = useStable((level: string, shape: number[], own: boolean) => {
    if (!plan || !lv || lv.id !== level) return;
    if (joining) {
      const was = lv.rooms?.find(q => q.id === room);
      const at = was && joinRect(was.at, boxOf(shape), joinReach(mm));
      if (!at) {
        toastBad('Эта часть не касается помещения. Протяните прямоугольник вплотную к нему');
        return;
      }
      const next = reshapeRoom(lv, room, at, { join: true });
      commit(setLevel(plan, i, next));
      setJoin('');
      onSel({ k: 'room', id: room });
      label(next, room);
      return;
    }
    if (!own && covers(shape, lv)) {
      toastBad(LOST);
      return;
    }
    if ((lv.rooms?.length ?? 0) >= PLAN_ROOMS) {
      toastBad('На этаже уже ' + PLAN_ROOMS + ' помещений, это предел');
      return;
    }
    const id = nid();
    const next = addRoom(lv, { id, name: freeName(lv), at: shape.map(v => Math.round(v * 10) / 10) });
    commit(setLevel(plan, i, next));
    onSel({ k: 'room', id });
    label(next, id);
  });

  const scaled = (): boolean => {
    if (mm) return true;
    toastBad(NO_SCALE);
    onScale();
    return false;
  };

  const onRect = (r: Rect) => {
    if (!lv || !scaled()) return;
    if ((r[2] - r[0]) * mm < ROOM_MIN || (r[3] - r[1]) * mm < ROOM_MIN) {
      toastBad('Прямоугольник слишком мал: сторона помещения от 0,5 м');
      return;
    }
    place(lv.id, rectAt(r), true);
  };

  const onPath = (at: number[]): boolean => {
    if (!lv || !scaled()) return false;
    if (!isSimple(at)) {
      toastBad('Стены контура пересекаются. Уберите последний угол и обведите без пересечений');
      return false;
    }
    if (roomArea(at, mm) < AREA_MIN) {
      toastBad('Контур слишком мал: площадь помещения от 0,3 м²');
      return false;
    }
    place(lv.id, at, true);
    return true;
  };

  const onRoom = (x: number, y: number) => {
    if (!lv || busy) return;
    const hit = roomAt(lv, x, y);
    if (hit && !joining) {
      onSel({ k: 'room', id: hit.id });
      return;
    }
    if (hit) {
      toastBad('Нажмите рядом с помещением, а не внутри него');
      return;
    }
    if (!scaled()) return;
    if (!img) {
      const half = BLANK_MM / mm / 2;
      const max = PLAN_GRID * lv.ratio;
      place(lv.id, rectAt([Math.max(0, x - half), Math.max(0, y - half), Math.min(PLAN_GRID, x + half), Math.min(max, y + half)]), true);
      return;
    }
    setBusy(true);
    searchRoom(img, x, y, mm, joining)
      .then(r => { if (r) place(lv.id, r, false); else toastBad(LOST); }, () => toastBad(LOST))
      .finally(() => setBusy(false));
  };

  const putGap = useStable((level: string, k: GapKind, x: number, y: number, found: [number, number] | null) => {
    if (!plan || !lv || lv.id !== level) return;
    const s = nearWall(lv, x, y, wallReach(lv));
    if (!s) return;
    const w = found ? (found[1] - found[0]) * mm : 0;
    const good = found && w >= GAP_MIN && w <= GAP_MAX;
    const id = nid();
    commit(setLevel(plan, i, addGap(lv, gapFrom(id, k, s, good ? (found[0] + found[1]) / 2 : s.t, good ? found[1] - found[0] : GAP_MM[k] / mm))));
    onSel({ k: 'gap', id });
  });

  const onGap = (k: GapKind, x: number, y: number) => {
    if (!lv || busy || !scaled()) return;
    const s = nearWall(lv, x, y, wallReach(lv));
    if (!s) {
      toastBad(lv.rooms ? 'Нажмите ближе к стене обведённого помещения' : 'Сначала обведите помещение, потом ставьте двери и окна');
      return;
    }
    if ((lv.gaps?.length ?? 0) >= PLAN_GAPS) {
      toastBad('На этаже уже ' + PLAN_GAPS + ' проёмов, это предел');
      return;
    }
    if (!img) {
      putGap(lv.id, k, x, y, null);
      return;
    }
    setBusy(true);
    searchGap(img, s.edge, s.t, mm)
      .then(g => putGap(lv.id, k, x, y, g), () => putGap(lv.id, k, x, y, null))
      .finally(() => setBusy(false));
  };

  const tilt = fresh && skew?.id === img && Math.abs(skew?.deg ?? 0) >= TILT_MIN ? skew?.deg ?? 0 : 0;
  const applyTilt = useStable((level: string, deg: number, x: PlanImage & { scale: number }) => {
    if (!plan || !lv || lv.id !== level) return;
    if (lv.rooms) {
      toastBad('Снимок не выровнен: на плане уже есть помещения');
      return;
    }
    commit(setLevel(plan, i, { ...tiltLevel(lv, deg, x.ratio, x.scale), img: x.img }));
    tell('Снимок выровнен');
  });
  const straighten = () => {
    if (!lv || !img || !tilt || busy) return;
    setBusy(true);
    tiltPlanImage(img, -tilt)
      .then(x => applyTilt(lv.id, -tilt, x), e => toastBad(imageFail(e)))
      .finally(() => setBusy(false));
  };

  return { busy, joining, setJoining: v => setJoin(v ? room : ''), tilt, straighten, onRect, onPath, onRoom, onGap };
}

