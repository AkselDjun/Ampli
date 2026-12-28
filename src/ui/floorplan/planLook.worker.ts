import type { LookStep, Looked, Net } from './planLook';
import { readShot } from './planLook';

export type LookAsk = { base: string; bmp: ImageBitmap };
export type LookSay = { step: LookStep } | { done: Looked } | { fail: string };

interface Tensor { data: Float32Array }
interface Session { run: (x: Record<string, Tensor>) => Promise<Record<string, Tensor>> }
interface Engine {
  env: { wasm: { numThreads: number; wasmPaths: string; wasmBinary: ArrayBuffer } };
  Tensor: new (type: 'float32', data: Float32Array, dims: number[]) => Tensor;
  InferenceSession: { create: (net: Uint8Array, o: { executionProviders: string[] }) => Promise<Session> };
}

const say = (x: LookSay): void => self.postMessage(x);

let ready: Promise<Net> | null = null;

async function unpacked(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(url.split('/').pop());
  const all = new Uint8Array(await r.arrayBuffer());
  if (all[0] !== 0x1f || all[1] !== 0x8b) return all.buffer;
  return new Response(new Blob([all]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

async function open(base: string): Promise<Net> {
  const at = (file: string): string => base + file;
  const [ort, wasm, model] = await Promise.all([import(at('ort.wasm.min.mjs')) as Promise<Engine>, unpacked(at('ort.wasm.gz')), unpacked(at('plan.onnx.gz'))]);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = base;
  ort.env.wasm.wasmBinary = wasm;
  const net = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ['wasm'] });
  return async (x, w, h) => (await net.run({ x: new ort.Tensor('float32', x, [1, 3, h, w]) })).y.data;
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
