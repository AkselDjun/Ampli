export const RATE = 16000;
export const BINS = 80;
const LEN = 400;
const STEP = 160;
const FFT = 512;
const LOW = 20;
const HIGH = RATE / 2 - 400;
const FLOOR = 1.1920929e-7;

const mel = (hz: number): number => 1127 * Math.log(1 + hz / 700);
const WINDOW = Float64Array.from({ length: LEN }, (_, i) => Math.pow(0.5 - 0.5 * Math.cos(2 * Math.PI * i / (LEN - 1)), 0.85));

const BANK: { from: number; w: number[] }[] = Array.from({ length: BINS }, (_, b) => {
  const d = (mel(HIGH) - mel(LOW)) / (BINS + 1);
  const left = mel(LOW) + b * d;
  const mid = left + d;
  const right = mid + d;
  let from = -1;
  const w: number[] = [];
  for (let k = 0; k < FFT / 2; k++) {
    const m = mel(k * RATE / FFT);
    if (m <= left || m >= right) continue;
    if (from < 0) from = k;
    w.push(m <= mid ? (m - left) / d : (right - m) / d);
  }
  return { from: Math.max(0, from), w };
});

function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const r = re[i];
      re[i] = re[j];
      re[j] = r;
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    for (let k = 0; k < half; k++) {
      const c = Math.cos(-2 * Math.PI * k / size);
      const s = Math.sin(-2 * Math.PI * k / size);
      for (let a = k; a < n; a += size) {
        const b = a + half;
        const r = re[b] * c - im[b] * s;
        const m = re[b] * s + im[b] * c;
        re[b] = re[a] - r;
        im[b] = im[a] - m;
        re[a] += r;
        im[a] += m;
      }
    }
  }
}

export function fbank(x: Float32Array): { data: Float32Array; frames: number } {
  const n = x.length;
  const frames = n ? Math.floor((n + STEP / 2) / STEP) : 0;
  const data = new Float32Array(frames * BINS);
  const at = (i: number): number => {
    let k = i;
    while (k < 0 || k >= n) k = k < 0 ? -k - 1 : 2 * n - 1 - k;
    return x[k];
  };
  const re = new Float64Array(FFT);
  const im = new Float64Array(FFT);
  for (let t = 0; t < frames; t++) {
    const start = t * STEP + STEP / 2 - LEN / 2;
    re.fill(0);
    im.fill(0);
    let mean = 0;
    for (let i = 0; i < LEN; i++) mean += re[i] = at(start + i);
    mean /= LEN;
    for (let i = LEN - 1; i >= 0; i--) re[i] = (re[i] - mean - 0.97 * (re[Math.max(0, i - 1)] - mean)) * WINDOW[i];
    fft(re, im);
    BANK.forEach(({ from, w }, b) => {
      let sum = 0;
      for (let i = 0; i < w.length; i++) sum += w[i] * (re[from + i] ** 2 + im[from + i] ** 2);
      data[t * BINS + b] = Math.log(Math.max(sum, FLOOR));
    });
  }
  return { data, frames };
}

const QUIET_LEAD = RATE / 4;
const LOUD_PART = 0.08;

export function withoutLead(x: Float32Array): Float32Array {
  const size = RATE / 50;
  const loud: number[] = [];
  for (let i = 0; i + size <= x.length; i += size) {
    let sum = 0;
    for (let k = i; k < i + size; k++) sum += x[k] * x[k];
    loud.push(Math.sqrt(sum / size));
  }
  const top = loud.reduce((m, v) => Math.max(m, v), 0);
  const first = top > 0 ? loud.findIndex(v => v >= top * LOUD_PART) : 0;
  return x.subarray(Math.max(0, first * size - QUIET_LEAD));
}
