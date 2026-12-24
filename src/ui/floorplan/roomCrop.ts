import { PLAN_GRID } from '../../core/planpoints';
import { boxOf } from '../../core/roomplan';
import { evenLight } from '../planOcr';

const TEXT_SIDE = 1100;
const ZOOM_MAX = 6;
const EDGE = 0.02;
const INK = 235;
const LINE = 0.08;
const HOLLOW = 0.2;

export function eraseLines(px: Uint8ClampedArray, w: number, h: number): void {
  const long = Math.max(w, h) * LINE;
  const seen = new Uint8Array(w * h);
  for (let i = 0; i < seen.length; i++) {
    if (seen[i] || px[i * 4] >= INK) continue;
    const part = [i];
    let [l, r, t, b] = [w, 0, h, 0];
    seen[i] = 1;
    for (let n = 0; n < part.length; n++) {
      const x = part[n] % w;
      const y = Math.floor(part[n] / w);
      [l, r, t, b] = [Math.min(l, x), Math.max(r, x), Math.min(t, y), Math.max(b, y)];
      for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) {
        const j = v * w + u;
        if (seen[j] || px[j * 4] >= INK) continue;
        seen[j] = 1;
        part.push(j);
      }
    }
    const [bw, bh] = [r - l + 1, b - t + 1];
    if (Math.max(bw, bh) > long && part.length < bw * bh * HOLLOW) for (const j of part) px.fill(255, j * 4, j * 4 + 4);
  }
}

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
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = Math.max(cv.width, cv.height) * EDGE;
  ctx.closePath();
  ctx.stroke();
  const data = ctx.getImageData(0, 0, cv.width, cv.height);
  evenLight(data.data, cv.width, cv.height);
  eraseLines(data.data, cv.width, cv.height);
  ctx.putImageData(data, 0, 0);
  return cv;
}
