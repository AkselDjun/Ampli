import { tableOf } from '../../core/plansheet';
import type { Edge } from '../../core/roomplan';
import { rectAt } from '../../core/roomplan';
import type { Ink, WallInks } from '../../core/wallfind';
import { findGap, inkOf, roomIn, skewOf, wallInks } from '../../core/wallfind';
import { bridged, roomShape } from '../../core/wallshape';
import { getPhoto } from '../../store/photos';
import { fitSide } from '../photoScale';
import { evenLight } from '../planOcr';
import { loadImage } from './planImage';

const SIDE = 1200;
const BAND_MM = 60;
const GAP_REACH = 500;
const PAPER = 255;

interface Sheet {
  gray: Uint8Array;
  raw: Ink;
  inks: { mm: number; at: WallInks; shut?: Ink } | null;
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
  const gray = new Uint8Array(s.w * s.h);
  for (let i = 0; i < gray.length; i++) gray[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
  const table = tableOf(gray, s.w, s.h);
  evenLight(data, s.w, s.h);
  for (let i = 0; i < gray.length; i++) gray[i] = table?.[i] ? PAPER : data[i * 4];
  return { gray, raw: inkOf(gray, s.w, s.h), inks: null, k: s.w / 1000 };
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

function inksAt(s: Sheet, mm: number): WallInks {
  if (s.inks?.mm !== mm) s.inks = { mm, at: wallInks(s.gray, s.raw, mm / s.k) };
  return s.inks.at;
}

function shutAt(s: Sheet, mm: number): Ink {
  const inks = inksAt(s, mm);
  if (!s.inks) return inks.closed;
  return s.inks.shut ??= bridged(inks.walls, mm / s.k);
}

export async function searchRoom(id: string, x: number, y: number, mm: number, flat = false): Promise<number[] | null> {
  const s = await sheetOf(id);
  const inks = inksAt(s, mm);
  const [px, py] = [x * s.k, y * s.k];
  const rect = flat ? roomIn(inks, px, py) : null;
  const got = flat ? rect && rectAt(rect) : roomShape(inks, shutAt(s, mm), px, py, mm / s.k);
  return got && got.map(v => Math.round((v / s.k) * 10) / 10);
}

export async function searchGap(id: string, wall: Edge, along: number, mm: number): Promise<[number, number] | null> {
  const s = await sheetOf(id);
  const inks = inksAt(s, mm);
  const at = { ...wall, x: wall.x * s.k, y: wall.y * s.k, len: wall.len * s.k };
  const look = (ink: Ink) => findGap(ink, at, along * s.k, (GAP_REACH / mm) * s.k, Math.max(3, Math.round((BAND_MM / mm) * s.k)));
  const got = look(inks.thick) ?? look(inks.solid);
  return got && [got[0] / s.k, got[1] / s.k];
}

export const searchSkew = async (id: string): Promise<number> => skewOf((await sheetOf(id)).raw);
