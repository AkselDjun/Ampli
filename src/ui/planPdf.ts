import { OCR_MAX_SIDE } from './planOcr';
import { pdfReady } from './ocrCache';
import { isOnline } from './online';

interface PdfPage {
  getViewport: (o: { scale: number }) => { width: number; height: number };
  render: (o: { canvas: HTMLCanvasElement; viewport: unknown; background: string }) => { promise: Promise<void> };
}

interface PdfLib {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (o: Record<string, unknown>) => { promise: Promise<{ numPages: number; getPage: (n: number) => Promise<PdfPage> }>; destroy: () => Promise<void> };
}

export const isPdf = (f: File): boolean => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

export const pdfFail = async (what: string): Promise<string> => (isOnline() || await pdfReady()
  ? 'Не получилось открыть PDF. Если он защищён паролем, приложите скриншот ' + what
  : 'Чтобы открыть PDF в первый раз, нужен интернет. Без него приложите фото или скриншот ' + what);

export async function pdfPages(file: File, max: number): Promise<{ pages: File[]; total: number }> {
  const at = (p: string): string => new URL('ocr/' + p, document.baseURI).href;
  const lib = (await import(at('pdf.min.mjs'))) as PdfLib;
  lib.GlobalWorkerOptions.workerSrc = at('pdf.worker.min.mjs');
  const job = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), disableFontFace: true, wasmUrl: at('') });
  try {
    const doc = await job.promise;
    const pages: File[] = [];
    for (let i = 1; i <= Math.min(max, doc.numPages); i++) {
      const page = await doc.getPage(i);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: OCR_MAX_SIDE / Math.max(size.width, size.height, 1) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport, background: '#fff' }).promise;
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
      if (blob) pages.push(new File([blob], file.name + (doc.numPages > 1 ? ', стр. ' + i : ''), { type: 'image/png' }));
    }
    return { pages, total: doc.numPages };
  } finally {
    await job.destroy();
  }
}
