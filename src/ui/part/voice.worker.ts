import type { Hint, Signs, VoiceNets } from '../../core/voicebeam';
import { hear, hintsOf, readSigns, textOf } from '../../core/voicebeam';
import { BINS, fbank, withoutLead } from '../../core/voicesound';
import { VOICE_HINTS, mend } from '../../core/voicewords';
import { openNets, unpacked } from '../nets';

export type VoiceAsk = { base: string; sound?: Float32Array };
export type VoiceSay = { ready: true } | { text: string } | { fail: string };

const BOOST = 1;
const say = (x: VoiceSay): void => self.postMessage(x);

interface Ear { nets: VoiceNets; signs: Signs; hints: Hint }
let ear: Promise<Ear> | null = null;

async function open(base: string): Promise<Ear> {
  const [{ net: [sound, past, next], tensor, whole }, vocab] = await Promise.all([openNets(base, ['voice-sound.onnx.gz', 'voice-past.onnx.gz', 'voice-next.onnx.gz']), unpacked(base + 'voice-signs.txt.gz')]);
  const signs = readSigns(new TextDecoder().decode(vocab));
  return {
    signs,
    hints: hintsOf(VOICE_HINTS, signs, BOOST),
    nets: {
      sound: async (x, frames) => {
        const y = (await sound.run({ x: tensor(x, [1, frames, BINS]), x_lens: whole([frames], [1]) })).encoder_out;
        return { data: y.data, steps: y.dims[1], size: y.dims[2] };
      },
      past: async last => (await past.run({ y: whole(last, [1, last.length]) })).decoder_out.data,
      next: async (x, list) => {
        const size = x.length;
        const a = new Float32Array(size * list.length);
        const b = new Float32Array(size * list.length);
        list.forEach((p, i) => {
          a.set(x, i * size);
          b.set(p, i * size);
        });
        return (await next.run({ encoder_out: tensor(a, [list.length, size]), decoder_out: tensor(b, [list.length, size]) })).logit.data;
      }
    }
  };
}

self.onmessage = async ({ data: { base, sound } }: MessageEvent<VoiceAsk>) => {
  try {
    ear ??= open(base);
    const { nets, signs, hints } = await ear;
    if (!sound) {
      say({ ready: true });
      return;
    }
    say({ text: mend(textOf(await hear(nets, fbank(withoutLead(sound)), hints), signs)) });
  } catch (e) {
    ear = null;
    say({ fail: String(e) });
  }
};
