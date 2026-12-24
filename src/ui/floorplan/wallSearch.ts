import type { Rect } from '../../core/roomplan';
import type { Ink } from '../../core/wallfind';
import { findGap, findRect, inkOf, skewOf, thickOf } from '../../core/wallfind';
import { getPhoto } from '../../store/photos';
import { fitSide } from '../photoScale';
import { evenLight } from '../planOcr';
import { loadImage } from './planImage';

const SIDE = 1200;
const WALL_MM = 60;
const ROOM_MM = 600;
const BAND_MM = 60;
const GAP_REACH = 500;

interface Sheet {
  raw: Ink;
  thick: Map<number, Ink>;
  k: number;
}

const kept: { id: string; sheet: Promise<Sheet> }[] = [];

async function read(id: string): Promise<Sheet> {
  const blob = await getPhoto(id);
  if (!blob) throw new Error('no plan image');
  const img = await loadImage(blob);
  const s = fitSide(img.naturalWidth, img.naturalHeight, SIDE);
  const cv = document.createElement('canvas');
  cv.width = s.w;
  cv.height = s.h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('no canvas');
  ctx.drawImage(img, 0, 0, s.w, s.h);
  const { data } = ctx.getImageData(0, 0, s.w, s.h);
  evenLight(data, s.w, s.h);
  const gray = new Uint8Array(s.w * s.h);
  for (let i = 0; i < gray.length; i++) gray[i] = data[i * 4];
  return { raw: inkOf(gray, s.w, s.h), thick: new Map(), k: s.w / 1000 };
}

function sheetOf(id: string): Promise<Sheet> {
  const was = kept.find(x => x.id === id);
  if (was) return was.sheet;
  const sheet = read(id);
  kept.unshift({ id, sheet });
  kept.length = Math.min(kept.length, 2);
  sheet.catch(() => {
    const i = kept.findIndex(x => x.sheet === sheet);
    if (i >= 0) kept.splice(i, 1);
  });
  return sheet;
}

function thickAt(s: Sheet, mm: number): Ink {
  const px = Math.max(3, Math.round((WALL_MM / mm) * s.k));
  const was = s.thick.get(px);
  if (was) return was;
  const ink = thickOf(s.raw, px);
  s.thick.set(px, ink);
  return ink;
}

export async function searchRoom(id: string, x: number, y: number, mm: number): Promise<Rect | null> {
  const s = await sheetOf(id);
  const min = (ROOM_MM / mm) * s.k;
  const got = findRect(thickAt(s, mm), x * s.k, y * s.k, min) ?? findRect(s.raw, x * s.k, y * s.k, min);
  return got && (got.map(v => v / s.k) as Rect);
}

export async function searchGap(id: string, wall: { v: boolean; c: number; a: number; b: number; out: 1 | -1 }, along: number, mm: number): Promise<[number, number] | null> {
  const s = await sheetOf(id);
  const reach = GAP_REACH / mm;
  const got = findGap(thickAt(s, mm), wall.v, wall.c * s.k, along * s.k, (wall.a - reach) * s.k, (wall.b + reach) * s.k, wall.out * Math.max(3, Math.round((BAND_MM / mm) * s.k)));
  return got && [got[0] / s.k, got[1] / s.k];
}

export const searchSkew = async (id: string): Promise<number> => skewOf((await sheetOf(id)).raw);
