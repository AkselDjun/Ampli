import type { SeenDev } from '../../core/panelread';
import type { SightSay } from './panelSight.worker';

const HOLD_MS = 60_000;
const SRC_MAX = 2600;

let hand: Worker | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;

function drop(): void {
  clearTimeout(idle);
  hand?.terminate();
  hand = null;
}

async function opened(file: Blob): Promise<ImageBitmap> {
  const bmp = await createImageBitmap(file);
  const k = SRC_MAX / Math.max(bmp.width, bmp.height);
  if (k >= 1) return bmp;
  const small = await createImageBitmap(bmp, { resizeWidth: Math.round(bmp.width * k), resizeHeight: Math.round(bmp.height * k), resizeQuality: 'high' });
  bmp.close();
  return small;
}

export const canReadPanel = (): boolean => typeof Worker === 'function' && typeof OffscreenCanvas === 'function' && typeof createImageBitmap === 'function' && typeof DecompressionStream === 'function';

export async function readPanel(file: Blob, onShare: (share: number) => void, stop: AbortSignal): Promise<SeenDev[]> {
  const bmp = await opened(file);
  stop.throwIfAborted();
  clearTimeout(idle);
  const w = hand ??= new Worker(new URL('./panelSight.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<SeenDev[]>((ok, no) => {
    const end = (): void => {
      w.onmessage = null;
      w.onerror = null;
      stop.removeEventListener('abort', quit);
      idle = setTimeout(drop, HOLD_MS);
    };
    const quit = (): void => {
      end();
      drop();
      no(new Error('stopped'));
    };
    stop.addEventListener('abort', quit);
    w.onmessage = ({ data }: MessageEvent<SightSay>) => {
      if ('share' in data) {
        onShare(data.share);
        return;
      }
      end();
      if ('done' in data) ok(data.done);
      else no(new Error(data.fail));
    };
    w.onerror = e => {
      end();
      drop();
      no(new Error(e.message || 'worker'));
    };
    w.postMessage({ base: new URL('ocr/', document.baseURI).href, bmp }, [bmp]);
  });
}
