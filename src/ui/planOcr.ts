export const OCR_MIN_SIDE = 1600;
export const OCR_MAX_SIDE = 2400;

export interface OcrJob {
  done: Promise<string[]>;
  stop: () => void;
}

export function ocrSide(w: number, h: number): { w: number; h: number } {
  const long = Math.max(w, h);
  if (w <= 0 || h <= 0) return { w: 0, h: 0 };
  const k = long < OCR_MIN_SIDE ? Math.min(2, OCR_MIN_SIDE / long) : Math.min(1, OCR_MAX_SIDE / long);
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

async function prepare(file: Blob): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const s = ocrSide(bmp.width, bmp.height);
    if (s.w === bmp.width && s.h === bmp.height) {
      bmp.close();
      return file;
    }
    const cv = document.createElement('canvas');
    cv.width = s.w;
    cv.height = s.h;
    const ctx = cv.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, s.w, s.h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, s.w, s.h);
    bmp.close();
    return await new Promise(resolve => cv.toBlob(b => resolve(b ?? file), 'image/png'));
  } catch {
    return file;
  }
}

export function readPlanPhoto(file: Blob, onProgress: (share: number) => void): OcrJob {
  let stopped = false;
  let end: (() => Promise<unknown>) | null = null;
  let pass = 0;
  const done = (async () => {
    const [{ createWorker, OEM, PSM }, img] = await Promise.all([import('tesseract.js'), prepare(file)]);
    if (stopped) throw new Error('stopped');
    const at = (p: string): string => new URL('ocr/' + p, document.baseURI).href;
    const worker = await createWorker('rus', OEM.LSTM_ONLY, {
      workerPath: at('worker.min.js'),
      corePath: at(''),
      langPath: at(''),
      workerBlobURL: false,
      logger: m => {
        if (m.status === 'recognizing text') onProgress(0.3 + 0.35 * (pass + m.progress));
        else if (m.status.startsWith('loading')) onProgress(0.3 * m.progress);
      }
    });
    end = () => worker.terminate();
    if (stopped) {
      await worker.terminate();
      throw new Error('stopped');
    }
    try {
      const out: string[] = [];
      for (const mode of [PSM.SPARSE_TEXT, PSM.SINGLE_BLOCK]) {
        await worker.setParameters({ tessedit_pageseg_mode: mode });
        out.push((await worker.recognize(img)).data.text);
        pass++;
        if (stopped) break;
      }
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
