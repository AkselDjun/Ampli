import { nid } from '../../core/ids';
import { getPhoto, putPhoto } from '../../store/photos';
import { PHOTO_MAX_BYTES, fitSide } from '../photoScale';

const SIDE = 2000;
const QUALITY = 0.82;
const NARROW = 5;

export interface PlanImage {
  img: string;
  ratio: number;
}

export type ImageFail = 'type' | 'large' | 'narrow' | 'broken' | 'store';

export class PlanImageError extends Error {
  why: ImageFail;
  constructor(why: ImageFail) {
    super(why);
    this.why = why;
  }
}

export const IMAGE_FAIL: Record<ImageFail, string> = {
  type: 'Этот файл не открывается. Выберите фото, скриншот или PDF плана',
  large: 'Файл больше 30 МБ. Выберите поменьше',
  narrow: 'Снимок слишком вытянут. Обрежьте его по краям плана',
  broken: 'Не получилось открыть снимок. Попробуйте другой файл',
  store: 'Не удалось сохранить снимок: в браузере не хватает места'
};

export const imageFail = (e: unknown): string => IMAGE_FAIL[e instanceof PlanImageError ? e.why : 'broken'];

const load = (blob: Blob): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const src = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(src);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(src);
      reject(new PlanImageError('broken'));
    };
    img.src = src;
  });

async function redraw(blob: Blob, turn: boolean): Promise<PlanImage> {
  const img = await load(blob);
  const s = fitSide(img.naturalWidth, img.naturalHeight, SIDE);
  if (!s.w || !s.h) throw new PlanImageError('broken');
  const w = turn ? s.h : s.w;
  const h = turn ? s.w : s.h;
  if (Math.max(w / h, h / w) > NARROW) throw new PlanImageError('narrow');
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PlanImageError('broken');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  if (turn) {
    ctx.translate(w, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.drawImage(img, 0, 0, s.w, s.h);
  const out = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
  if (!out) throw new PlanImageError('broken');
  const id = nid();
  try {
    await putPhoto(id, out);
  } catch {
    throw new PlanImageError('store');
  }
  return { img: id, ratio: h / w };
}

export async function storePlanImage(file: File): Promise<PlanImage> {
  if (!file.type.startsWith('image/')) throw new PlanImageError('type');
  if (file.size > PHOTO_MAX_BYTES) throw new PlanImageError('large');
  return redraw(file, false);
}

export async function turnPlanImage(id: string): Promise<PlanImage> {
  const blob = await getPhoto(id);
  if (!blob) throw new PlanImageError('broken');
  return redraw(blob, true);
}
