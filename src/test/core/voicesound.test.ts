import { describe, expect, it } from 'vitest';
import { BINS, RATE, fbank, withoutLead } from '../../core/voicesound';

const wave = (n: number) => Float32Array.from({ length: n }, (_, i) => 0.4 * Math.sin(2 * Math.PI * 440 * i / 16000) + 0.2 * Math.sin(2 * Math.PI * 3100 * i / 16000 + 0.3) + i / 12000);

const REF: { frames: number; rows: [number, number[]][] } = {
  frames: 8,
  rows: [
    [0, [-5.244, -0.34, -0.588, -3.487, -3.829, 0.637, 0.413, -1.755]],
    [3, [-7.483, -5.268, -7.342, -13.934, -14.842, -8.339, -11.005, -15.942]],
    [7, [-5.789, 0.119, 0.495, -0.743, -0.36, 1.753, 0.743, -1.78]]
  ]
};

describe('начало записи', () => {
  const talk = (lead: number, noise = 0.0008) => Float32Array.from({ length: (lead + 2) * RATE }, (_, i) => (i < lead * RATE ? noise * Math.sin(i) : 0.4 * Math.sin(i / 8)));

  it('тишина до речи отрезается с запасом в четверть секунды', () => {
    expect(withoutLead(talk(3)).length / RATE).toBeCloseTo(2.25, 1);
    expect(withoutLead(talk(1)).length / RATE).toBeCloseTo(2.25, 1);
  });

  it('речь с самого начала, шум и пустая запись не меняются', () => {
    for (const x of [talk(0), talk(2, 0.2), new Float32Array(RATE), new Float32Array(0)]) expect(withoutLead(x)).toHaveLength(x.length);
  });
});

describe('признаки звука для сети', () => {
  it('совпадают с kaldi-native-fbank', () => {
    const f = fbank(wave(1200));
    const row = (t: number) => Array.from({ length: 8 }, (_, i) => f.data[t * BINS + i * 10]);
    expect(f.frames).toBe(REF.frames);
    for (const [t, want] of REF.rows) row(t).forEach((v, i) => expect(v).toBeCloseTo(want[i], 1));
  });
  it('пустая и очень короткая запись не ломают счёт', () => {
    expect(fbank(new Float32Array(0)).frames).toBe(0);
    const f = fbank(new Float32Array(200));
    expect(f.frames).toBe(1);
    expect(f.data.every(Number.isFinite)).toBe(true);
  });
});
