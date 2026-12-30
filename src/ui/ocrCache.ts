declare const __OCR_CACHE__: string;

const NAME: string = typeof __OCR_CACHE__ === 'string' ? __OCR_CACHE__ : 'workbox-ocr';
const PDF = ['pdf.min.mjs', 'pdf.worker.min.mjs'];
const PDF_ALL = [...PDF, 'jbig2.wasm', 'openjpeg.wasm', 'qcms_bg.wasm'];

const NET = ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort.wasm.gz', 'plan.onnx.gz'];

const PANEL = ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort.wasm.gz', 'panel-find.onnx.gz', 'panel-read.onnx.gz'];

const VOICE = ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort.wasm.gz', 'voice-sound.onnx.gz', 'voice-past.onnx.gz', 'voice-next.onnx.gz', 'voice-signs.txt.gz'];

const at = (file: string): string => new URL('ocr/' + file, document.baseURI).href;

async function kept(): Promise<string[]> {
  try {
    if (!(await caches.has(NAME))) return [];
    return (await (await caches.open(NAME)).keys()).map(r => r.url.split('/').pop() ?? '');
  } catch (e) {
    void e;
    return [];
  }
}

const hasPdf = (files: string[]): boolean => PDF.every(f => files.includes(f));
const hasPhoto = (files: string[]): boolean => files.includes('worker.min.js') && files.includes('rus.traineddata.gz') && files.some(f => f.startsWith('tesseract-core-'));

export const pdfReady = async (): Promise<boolean> => hasPdf(await kept());
const hasNet = (files: string[]): boolean => NET.every(f => files.includes(f));

export const netReady = async (): Promise<boolean> => hasNet(await kept());
export const panelNetReady = async (): Promise<boolean> => {
  const files = await kept();
  return PANEL.every(f => files.includes(f));
};
export const voiceReady = async (): Promise<boolean> => {
  const files = await kept();
  return VOICE.every(f => files.includes(f));
};

export const readerReady = async (): Promise<boolean> => {
  const files = await kept();
  return hasPdf(files) && hasPhoto(files) && hasNet(files);
};

export const canKeepReader = (): boolean => !!(navigator.serviceWorker as ServiceWorkerContainer | undefined)?.controller;

const keep = (names: readonly string[]): Promise<void>[] => names.map(async f => {
  const r = await fetch(at(f));
  if (!r.ok) throw new Error(f);
  await r.arrayBuffer();
});

export async function keepReader(): Promise<boolean> {
  const { warmReader } = await import('./planOcr');
  await Promise.all([warmReader(), ...keep([...PDF_ALL, ...NET])]);
  return readerReady();
}

export async function keepPanel(): Promise<boolean> {
  await Promise.all(keep(PANEL));
  return panelNetReady();
}

export async function keepVoice(): Promise<boolean> {
  await Promise.all(keep(VOICE));
  return voiceReady();
}
