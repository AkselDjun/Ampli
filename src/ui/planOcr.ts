import type { PlanPass, PlanWord } from '../core/planlabels';
import { mainTurn } from '../core/planlabels';

export const OCR_MIN_SIDE = 2400;
export const OCR_MAX_SIDE = 2400;
const SHADE_CELL = 24;

export interface OcrJob {
  done: Promise<PlanPass[]>;
  stop: () => void;
}

export function ocrSide(w: number, h: number): { w: number; h: number } {
  const long = Math.max(w, h);
  if (w <= 0 || h <= 0) return { w: 0, h: 0 };
  const k = long < OCR_MIN_SIDE ? Math.min(2, OCR_MIN_SIDE / long) : Math.min(1, OCR_MAX_SIDE / long);
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

export function evenLight(px: Uint8ClampedArray, w: number, h: number): void {
  const cw = Math.ceil(w / SHADE_CELL);
  const ch = Math.ceil(h / SHADE_CELL);
  const paper = new Float32Array(cw * ch);
  for (let i = 0, p = 0; p < w * h; i += 4, p++) {
    const v = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
    px[i] = v;
    const c = Math.floor(Math.floor(p / w) / SHADE_CELL) * cw + Math.floor((p % w) / SHADE_CELL);
    if (v > paper[c]) paper[c] = v;
  }
  const smooth = paper.map((_, c) => {
    const x = c % cw;
    const y = Math.floor(c / cw);
    let s = 0;
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (x + dx < 0 || x + dx >= cw || y + dy < 0 || y + dy >= ch) continue;
        s += paper[(y + dy) * cw + x + dx];
        n++;
      }
    }
    return s / n;
  });
  for (let y = 0, i = 0; y < h; y++) {
    const gy = Math.min(ch - 1, Math.max(0, (y + 0.5) / SHADE_CELL - 0.5));
    const y0 = Math.floor(gy);
    const y1 = Math.min(ch - 1, y0 + 1);
    for (let x = 0; x < w; x++, i += 4) {
      const gx = Math.min(cw - 1, Math.max(0, (x + 0.5) / SHADE_CELL - 0.5));
      const x0 = Math.floor(gx);
      const x1 = Math.min(cw - 1, x0 + 1);
      const fx = gx - x0;
      const top = smooth[y0 * cw + x0] * (1 - fx) + smooth[y0 * cw + x1] * fx;
      const low = smooth[y1 * cw + x0] * (1 - fx) + smooth[y1 * cw + x1] * fx;
      const base = Math.max(48, top + (low - top) * (gy - y0));
      const v = Math.min(255, (px[i] / base) * 255);
      px[i] = px[i + 1] = px[i + 2] = v;
      px[i + 3] = 255;
    }
  }
}

const canvas = (w: number, h: number): CanvasRenderingContext2D => {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('no canvas');
  return ctx;
};

export type Cut = [number, number, number, number];

export async function prepare(file: Blob, cut?: Cut): Promise<HTMLCanvasElement> {
  const bmp = await (cut ? createImageBitmap(file, cut[0], cut[1], cut[2] - cut[0], cut[3] - cut[1]) : createImageBitmap(file));
  const s = ocrSide(bmp.width, bmp.height);
  const ctx = canvas(s.w, s.h);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, s.w, s.h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, s.w, s.h);
  bmp.close();
  const data = ctx.getImageData(0, 0, s.w, s.h);
  evenLight(data.data, s.w, s.h);
  ctx.putImageData(data, 0, 0);
  return ctx.canvas;
}

function turned(src: HTMLCanvasElement, turn: PlanPass['turn']): HTMLCanvasElement {
  if (!turn) return src;
  const flat = turn === 180;
  const ctx = canvas(flat ? src.width : src.height, flat ? src.height : src.width);
  ctx.translate(ctx.canvas.width / 2, ctx.canvas.height / 2);
  ctx.rotate((turn * Math.PI) / 180);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  return ctx.canvas;
}

type TesseractWorker = Awaited<ReturnType<(typeof import('tesseract.js'))['createWorker']>>;

const spawn = async (logger?: (m: { status: string; progress: number }) => void) => {
  const { createWorker, OEM } = await import('tesseract.js');
  const at = (p: string): string => new URL('ocr/' + p, document.baseURI).href;
  return new Promise<TesseractWorker>((resolve, reject) => {
    createWorker('rus', OEM.LSTM_ONLY, {
      workerPath: at('worker.min.js'),
      corePath: at(''),
      langPath: at(''),
      workerBlobURL: false,
      errorHandler: (e: unknown) => reject(e instanceof Error ? e : new Error(String(e))),
      ...(logger ? { logger } : {})
    }).then(resolve, reject);
  });
};

type Mode = Parameters<Awaited<ReturnType<typeof spawn>>['setParameters']>[0]['tessedit_pageseg_mode'];

async function passOf(worker: Awaited<ReturnType<typeof spawn>>, img: HTMLCanvasElement, mode: Mode, turn: PlanPass['turn'], encode: (cv: HTMLCanvasElement) => HTMLCanvasElement | string = cv => cv, only = ''): Promise<PlanPass> {
  const cv = turned(img, turn);
  await worker.setParameters({ tessedit_pageseg_mode: mode, tessedit_char_whitelist: only });
  const { data } = await worker.recognize(encode(cv), {}, { blocks: true, text: false });
  const lines = (data.blocks ?? []).flatMap(b => b.paragraphs.flatMap(p => p.lines.map(l => l.words.map(
    (w): PlanWord => ({ t: w.text, x: w.bbox.x0, y: w.bbox.y0, w: w.bbox.x1 - w.bbox.x0, h: w.bbox.y1 - w.bbox.y0 })
  ))));
  return { turn, w: cv.width, h: cv.height, lines };
}

export interface RoomReader {
  read: (img: HTMLCanvasElement, block: boolean, turn: PlanPass['turn'], only?: string) => Promise<PlanPass>;
  close: () => void;
}

export async function openReader(): Promise<RoomReader> {
  const [{ PSM }, worker] = await Promise.all([import('tesseract.js'), spawn()]);
  return {
    read: (img, block, turn, only) => passOf(worker, img, block ? PSM.SINGLE_BLOCK : PSM.SPARSE_TEXT, turn, cv => cv.toDataURL('image/png'), only),
    close: () => { void worker.terminate(); }
  };
}

export async function warmReader(): Promise<void> {
  await (await spawn()).terminate();
}

export function readPlanPhoto(file: Blob, onProgress: (share: number) => void, enough: (passes: PlanPass[]) => boolean): OcrJob {
  let stopped = false;
  let end: (() => Promise<unknown>) | null = null;
  let pass = 0;
  const done = (async () => {
    const [{ PSM }, img] = await Promise.all([import('tesseract.js'), prepare(file)]);
    if (stopped) throw new Error('stopped');
    const worker = await spawn(m => {
      if (m.status === 'recognizing text') onProgress(0.3 + 0.7 * (1 - Math.pow(0.6, pass + m.progress)));
      else if (m.status.startsWith('loading')) onProgress(0.3 * m.progress);
    });
    end = () => worker.terminate();
    if (stopped) {
      await worker.terminate();
      throw new Error('stopped');
    }
    try {
      const out: PlanPass[] = [];
      const read = async (mode: typeof PSM[keyof typeof PSM], turn: PlanPass['turn']) => {
        if (stopped) return;
        out.push(await passOf(worker, img, mode, turn));
        pass++;
      };
      await read(PSM.SPARSE_TEXT, 0);
      await read(PSM.SPARSE_TEXT, 90);
      if (!enough(out)) await read(PSM.SPARSE_TEXT, 270);
      if (!enough(out)) await read(PSM.SPARSE_TEXT, 180);
      const base = mainTurn(out);
      await read(PSM.SINGLE_BLOCK, base);
      const side = ((base + 90) % 360) as PlanPass['turn'];
      if (!out.some(p => p.turn === side)) await read(PSM.SPARSE_TEXT, side);
      return out;
    } finally {
      end = null;
      await worker.terminate();
    }
  })();
  return {
    done,
    stop: () => {
      stopped = true;
      void end?.();
    }
  };
}
