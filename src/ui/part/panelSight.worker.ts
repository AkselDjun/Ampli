import type { SeenDev } from '../../core/panelread';
import { devsOf } from '../../core/panelread';
import type { TextNets } from '../../core/panelsight';
import { wordsOf } from '../../core/panelsight';
import { PANEL_SIGNS } from '../../core/panelsigns';
import { openNets } from '../nets';

export type SightAsk = { base: string; bmp: ImageBitmap };
export type SightSay = { share: number } | { done: SeenDev[] } | { fail: string };

const say = (x: SightSay): void => self.postMessage(x);

let ready: Promise<TextNets> | null = null;

async function open(base: string): Promise<TextNets> {
  const { net: [find, read], tensor } = await openNets(base, ['panel-find.onnx.gz', 'panel-read.onnx.gz']);
  return {
    find: async (x, w, h) => (await find.run({ [find.inputNames[0]]: tensor(x, [1, 3, h, w]) }))[find.outputNames[0]].data,
    read: async (x, w) => {
      const y = (await read.run({ [read.inputNames[0]]: tensor(x, [1, 3, 48, w]) }))[read.outputNames[0]];
      return { data: y.data, steps: y.dims[1], signs: y.dims[2] };
    }
  };
}

self.onmessage = async ({ data: { base, bmp } }: MessageEvent<SightAsk>) => {
  try {
    say({ share: 0 });
    ready ??= open(base);
    const nets = await ready;
    const { width: w, height: h } = bmp;
    const ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('no canvas');
    ctx.drawImage(bmp, 0, 0);
    bmp.close();
    const got = await wordsOf(nets, { w, h, px: ctx.getImageData(0, 0, w, h).data }, PANEL_SIGNS, share => say({ share }));
    say({ done: devsOf(got.words).map(d => ({ ...d, x: d.x / got.w, y: d.y / got.h })) });
  } catch (e) {
    ready = null;
    say({ fail: String(e) });
  }
};
