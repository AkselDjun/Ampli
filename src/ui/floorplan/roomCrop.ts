import { PLAN_GRID } from '../../core/planpoints';
import { boxOf } from '../../core/roomplan';
import { evenLight } from '../planOcr';

const TEXT_SIDE = 1100;
const ZOOM_MAX = 6;

export function cropRoom(img: HTMLImageElement, at: number[]): HTMLCanvasElement {
  const k = img.naturalWidth / PLAN_GRID;
  const [l, t, r, b] = boxOf(at).map(v => v * k);
  const zoom = Math.min(ZOOM_MAX, Math.max(1, TEXT_SIDE / Math.max(r - l, b - t)));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round((r - l) * zoom));
  cv.height = Math.max(1, Math.round((b - t) * zoom));
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('no canvas');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < at.length; i += 2) ctx.lineTo((at[i] * k - l) * zoom, (at[i + 1] * k - t) * zoom);
  ctx.clip();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, l, t, r - l, b - t, 0, 0, cv.width, cv.height);
  ctx.restore();
  const data = ctx.getImageData(0, 0, cv.width, cv.height);
  evenLight(data.data, cv.width, cv.height);
  ctx.putImageData(data, 0, 0);
  return cv;
}
