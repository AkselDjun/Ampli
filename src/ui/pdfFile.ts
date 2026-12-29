import regUrl from '../styles/ampli-pdf-400.ttf?url';
import boldUrl from '../styles/ampli-pdf-700.ttf?url';
import type { Face, PdfImage } from '../core/pdf';
import { PdfDoc, readFace } from '../core/pdf';
import type { Pic } from '../core/pdflayout';
import { layout } from '../core/pdflayout';
import { blocksOf, imagesOf } from './pdfBlocks';

const PHOTO_SIDE = 1400;
const SIGN_SIDE = 700;

let faces: Promise<[Face, Face]> | null = null;

const load = async (url: string): Promise<Face> => {
  const r = await fetch(url);
  if (!r.ok) throw new Error('font ' + r.status);
  return readFace(new Uint8Array(await r.arrayBuffer()));
};

export function pdfFaces(): Promise<[Face, Face]> {
  faces ??= Promise.all([load(regUrl), load(boldUrl)]).catch((e: unknown) => {
    faces = null;
    throw e;
  });
  return faces;
}

const open = (src: string): Promise<HTMLImageElement> => new Promise((ok, bad) => {
  const i = new Image();
  i.onload = () => ok(i);
  i.onerror = () => bad(new Error('image'));
  i.src = src;
});

export async function readImage(src: string): Promise<PdfImage> {
  const i = await open(src);
  const sign = src.startsWith('data:image/png');
  const k = Math.min(1, (sign ? SIGN_SIDE : PHOTO_SIDE) / Math.max(i.naturalWidth, i.naturalHeight));
  const w = Math.max(1, Math.round(i.naturalWidth * k));
  const h = Math.max(1, Math.round(i.naturalHeight * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) throw new Error('canvas');
  if (!sign) {
    g.fillStyle = 'white';
    g.fillRect(0, 0, w, h);
  }
  g.drawImage(i, 0, 0, w, h);
  if (!sign) {
    const b = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', 0.82));
    if (!b) throw new Error('jpeg');
    return { w, h, jpeg: new Uint8Array(await b.arrayBuffer()) };
  }
  const d = g.getImageData(0, 0, w, h).data;
  const rgb = new Uint8Array(w * h * 3);
  const alpha = new Uint8Array(w * h);
  for (let n = 0; n < w * h; n++) {
    rgb.set(d.subarray(n * 4, n * 4 + 3), n * 3);
    alpha[n] = d[n * 4 + 3];
  }
  return { w, h, rgb, alpha };
}

export async function pdfOf(doc: Element, title: string, get: (src: string) => Promise<PdfImage> = readImage): Promise<Uint8Array> {
  const [reg, bold] = await pdfFaces();
  const blocks = blocksOf(doc);
  const out = new PdfDoc(reg, bold, title);
  const pics = new Map<string, Pic>();
  for (const src of imagesOf(blocks)) {
    const img = await get(src);
    pics.set(src, { id: out.image(img), w: img.w, h: img.h });
  }
  layout(out, reg, bold, blocks, pics);
  return out.bytes();
}

export const pdfName = (doc: string, project: string): string => (doc + ' ' + project).replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) + '.pdf';
