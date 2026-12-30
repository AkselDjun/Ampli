import { RATE } from '../../core/voicesound';
import type { VoiceAsk, VoiceSay } from './voice.worker';

const HOLD_MS = 60_000;
const QUIET = 0.004;
const MIN_S = 0.4;
export const TALK_MAX_S = 30;

export type VoiceWhy = 'denied' | 'none' | 'quiet' | 'fail';
export class VoiceError extends Error {
  readonly why: VoiceWhy;
  constructor(why: VoiceWhy) {
    super(why);
    this.why = why;
  }
}

let hand: Worker | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;

function drop(): void {
  clearTimeout(idle);
  hand?.terminate();
  hand = null;
}

const open = (): Worker => {
  clearTimeout(idle);
  return hand ??= new Worker(new URL('./voice.worker.ts', import.meta.url), { type: 'module' });
};
const base = (): string => new URL('ocr/', document.baseURI).href;

export const canTalk = (): boolean => typeof Worker === 'function' && typeof MediaRecorder === 'function' && typeof OfflineAudioContext === 'function' && typeof DecompressionStream === 'function' && !!(navigator.mediaDevices as MediaDevices | undefined)?.getUserMedia;

export interface Talk { done: Promise<Blob>; stop: () => void }

export async function talk(): Promise<Talk> {
  const mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true, autoGainControl: true } }).catch((e: unknown) => {
    throw new VoiceError(e instanceof DOMException && (e.name === 'NotFoundError' || e.name === 'NotReadableError') ? 'none' : 'denied');
  });
  const off = (): void => mic.getTracks().forEach(t => t.stop());
  try {
    const rec = new MediaRecorder(mic);
    const parts: Blob[] = [];
    const stop = (): void => {
      if (rec.state !== 'inactive') rec.stop();
    };
    const timer = setTimeout(stop, TALK_MAX_S * 1000);
    const done = new Promise<Blob>(ok => {
      rec.ondataavailable = e => parts.push(e.data);
      rec.onstop = () => {
        clearTimeout(timer);
        off();
        ok(new Blob(parts, { type: rec.mimeType }));
      };
    });
    mic.getTracks().forEach(t => t.addEventListener('ended', stop));
    rec.start();
    return { done, stop };
  } catch (e) {
    off();
    throw e;
  }
}

async function soundOf(blob: Blob): Promise<Float32Array> {
  const raw = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await blob.arrayBuffer()).catch(() => null);
  if (!raw || raw.duration < MIN_S) throw new VoiceError('quiet');
  const ctx = new OfflineAudioContext(1, Math.ceil(raw.duration * RATE), RATE);
  const src = ctx.createBufferSource();
  src.buffer = raw;
  src.connect(ctx.destination);
  src.start();
  const x = (await ctx.startRendering()).getChannelData(0);
  let sum = 0;
  for (const v of x) sum += v * v;
  if (Math.sqrt(sum / x.length) < QUIET) throw new VoiceError('quiet');
  return x;
}

export function warmVoice(): void {
  open().postMessage({ base: base() } satisfies VoiceAsk);
  idle = setTimeout(drop, HOLD_MS);
}

export async function wordsFrom(blob: Blob, stop: AbortSignal): Promise<string> {
  const sound = await soundOf(blob);
  stop.throwIfAborted();
  const w = open();
  return new Promise<string>((ok, no) => {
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
    const fail = (): void => {
      end();
      drop();
      no(new VoiceError('fail'));
    };
    stop.addEventListener('abort', quit);
    w.onmessage = ({ data }: MessageEvent<VoiceSay>) => {
      if ('fail' in data) fail();
      if (!('text' in data)) return;
      end();
      if (data.text) ok(data.text);
      else no(new VoiceError('quiet'));
    };
    w.onerror = fail;
    w.postMessage({ base: base(), sound } satisfies VoiceAsk);
  });
}
