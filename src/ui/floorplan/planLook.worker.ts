import type { LookStep, Looked, Net } from './planLook';
import { readShot } from './planLook';
import { openNets } from '../nets';

export type LookAsk = { base: string; bmp: ImageBitmap };
export type LookSay = { step: LookStep } | { done: Looked } | { fail: string };

const say = (x: LookSay): void => self.postMessage(x);

let ready: Promise<Net> | null = null;

async function open(base: string): Promise<Net> {
  const { net, tensor } = await openNets(base, ['plan.onnx.gz']);
  return async (x, w, h) => (await net[0].run({ x: tensor(x, [1, 3, h, w]) })).y.data;
}

self.onmessage = async ({ data }: MessageEvent<LookAsk>) => {
  try {
    say({ step: 'load' });
    ready ??= open(data.base);
    const net = await ready;
    say({ done: await readShot(net, data.bmp, step => say({ step })) });
  } catch (e) {
    ready = null;
    say({ fail: String(e) });
  }
};
