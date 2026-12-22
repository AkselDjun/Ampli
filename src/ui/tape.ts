import { zipSync } from 'fflate';
import type { StkCell, TapeCut, TapeLabel, TapeWidth } from '../core/stickers';
import { MOD_MM, tapeLabels, tapePx } from '../core/stickers';

const css = (name: string, fallback: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

function fit(g: CanvasRenderingContext2D, text: string, max: number, size: number, weight: number, family: string): number {
  let s = size;
  g.font = weight + ' ' + s + 'px ' + family;
  while (s > 8 && g.measureText(text).width > max) {
    s -= 1;
    g.font = weight + ' ' + s + 'px ' + family;
  }
  return s;
}

function drawCell(g: CanvasRenderingContext2D, c: StkCell, x: number, w: number, h: number, family: string, two: boolean): void {
  const pad = Math.max(4, Math.round(w * 0.06));
  const max = w - pad * 2;
  const mid = x + w / 2;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const top = c.no;
  const name = c.nm || c.sub;
  const body = c.rcd ? c.rcd + (name ? ' · ' + name : '') : c.grp ? (name ? name + ' · ' : '') + c.grp : name;
  if (!two) {
    fit(g, top + ' ' + body, max, Math.round(h * 0.6), 600, family);
    g.fillText(top + (body ? ' ' + body : ''), mid, h / 2, max);
    return;
  }
  fit(g, top, max, Math.round(h * 0.42), 700, family);
  g.fillText(top, mid, h * 0.3, max);
  fit(g, body, max, Math.round(h * 0.34), 400, family);
  g.fillText(body, mid, h * 0.72, max);
}

export function renderTape(l: TapeLabel, width: TapeWidth): Promise<Uint8Array> {
  const h = tapePx(width);
  const w = tapePx(l.mm);
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d');
  if (!g) return Promise.reject(new Error('no canvas'));
  const paper = css('--print-paper', 'white');
  const ink = css('--print-ink', 'black');
  const family = css('--font-body', 'sans-serif');
  g.fillStyle = paper;
  g.fillRect(0, 0, w, h);
  g.fillStyle = ink;
  g.strokeStyle = ink;
  g.lineWidth = 2;
  const two = width >= 12;
  let x = 0;
  l.cells.forEach((c, i) => {
    const cw = tapePx(c.mod * MOD_MM);
    if (i > 0) {
      g.beginPath();
      g.moveTo(x + 1, 0);
      g.lineTo(x + 1, h);
      g.stroke();
    }
    drawCell(g, c, x, cw, h, family, two);
    x += cw;
  });
  return new Promise((ok, bad) => cv.toBlob(b => (b ? b.arrayBuffer().then(buf => ok(new Uint8Array(buf)), bad) : bad(new Error('no blob'))), 'image/png'));
}

export async function tapeZip(rows: StkCell[][], cut: TapeCut, width: TapeWidth): Promise<{ data: Uint8Array; count: number }> {
  const labels = tapeLabels(rows, cut);
  const files: Record<string, Uint8Array> = {};
  for (const l of labels) files[l.file] = await renderTape(l, width);
  return { data: zipSync(files, { level: 0 }), count: labels.length };
}
