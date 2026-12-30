export interface Whole { data: BigInt64Array; dims: readonly number[] }
export interface Tensor { data: Float32Array; dims: readonly number[] }
export interface Session { inputNames: readonly string[]; outputNames: readonly string[]; run: (x: Record<string, Tensor | Whole>) => Promise<Record<string, Tensor>> }

interface Engine {
  env: { wasm: { numThreads: number; wasmPaths: string; wasmBinary: ArrayBuffer } };
  Tensor: { new (type: 'float32', data: Float32Array, dims: number[]): Tensor; new (type: 'int64', data: BigInt64Array, dims: number[]): Whole };
  InferenceSession: { create: (net: Uint8Array, o: { executionProviders: string[] }) => Promise<Session> };
}

export async function unpacked(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(url.split('/').pop());
  const all = new Uint8Array(await r.arrayBuffer());
  if (all[0] !== 0x1f || all[1] !== 0x8b) return all.buffer;
  return new Response(new Blob([all]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

export async function openNets(base: string, files: readonly string[]): Promise<{ net: Session[]; tensor: (x: Float32Array, dims: number[]) => Tensor; whole: (x: readonly number[], dims: number[]) => Whole }> {
  const at = (file: string): string => base + file;
  const [ort, wasm, ...models] = await Promise.all([import(at('ort.wasm.min.mjs')) as Promise<Engine>, unpacked(at('ort.wasm.gz')), ...files.map(f => unpacked(at(f)))]);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = base;
  ort.env.wasm.wasmBinary = wasm;
  const net: Session[] = [];
  for (const m of models) net.push(await ort.InferenceSession.create(new Uint8Array(m), { executionProviders: ['wasm'] }));
  return { net, tensor: (x, dims) => new ort.Tensor('float32', x, dims), whole: (x, dims) => new ort.Tensor('int64', BigInt64Array.from(x, BigInt), dims) };
}
