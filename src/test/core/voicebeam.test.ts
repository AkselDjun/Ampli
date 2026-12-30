import { describe, expect, it } from 'vitest';
import type { VoiceNets } from '../../core/voicebeam';
import { hear, hintsOf, readSigns, signsOf, stepHint, textOf } from '../../core/voicebeam';

const SIGNS = readSigns(['<blk>\t0', '<sos/eos>\t0', '<unk>\t0', '▁у\t-3', 'з\t-3', 'о\t-3', 'ы\t-3', '▁узо\t-4', '▁\t-3', 'у\t-5'].join('\n'));
const id = (t: string) => SIGNS.text.indexOf(t);
const nets = (rows: Record<string, number>[]): VoiceNets => ({
  sound: () => Promise.resolve({ data: Float32Array.from(rows, (_, i) => i), steps: rows.length, size: 1 }),
  past: () => Promise.resolve(new Float32Array(1)),
  next: (x, past) => Promise.resolve(Float32Array.from(past.flatMap(() => SIGNS.text.map(t => rows[x[0]][t] ?? -9))))
});
const none = hintsOf([], SIGNS, 0);
const SOUND = { data: new Float32Array(80), frames: 1 };

describe('распознавание фразы', () => {
  it('слово делится на знаки сети самым вероятным способом', () => {
    expect(signsOf('узо', SIGNS)).toEqual([id('▁узо')]);
    expect(signsOf('узы', SIGNS)).toEqual([id('▁у'), id('з'), id('ы')]);
    expect(signsOf('щит', SIGNS)).toBeNull();
  });

  it('тишина даёт пустой текст, повтор через паузу остаётся', async () => {
    expect(await hear(nets([{ '<blk>': 5 }, { '<blk>': 5 }]), SOUND, none)).toEqual({ ids: [], at: [] });
    const ids = await hear(nets([{ '▁у': 5 }, { '<blk>': 5 }, { '▁у': 5 }]), SOUND, none);
    expect(textOf(ids, SIGNS)).toBe('у у');
  });

  it('долгая пауза между словами становится запятой', () => {
    const ids = [id('▁узо'), id('▁узо'), id('▁у'), id('з')];
    expect(textOf({ ids, at: [3, 10, 40, 80] }, SIGNS)).toBe('узо узо, уз');
  });

  it('подсказка склоняет к слову электрика только при близком звучании', async () => {
    const near: Record<string, number>[] = [{ '▁': 5 }, { 'у': 5 }, { 'з': 5 }, { 'ы': 3, 'о': 2.5 }];
    const only = { ...SIGNS, score: SIGNS.score.map((s, i) => (i === id('▁узо') || i === id('▁у') ? -99 : s)) };
    const hints = hintsOf(['узо'], only, 1.5);
    expect(textOf(await hear(nets(near), SOUND, none), SIGNS)).toBe('узы');
    expect(textOf(await hear(nets(near), SOUND, hints), SIGNS)).toBe('узо');
    const far: Record<string, number>[] = [{ '▁': 5 }, { 'у': 5 }, { 'з': 5 }, { 'ы': 9, 'о': -3 }];
    expect(textOf(await hear(nets(far), SOUND, hints), SIGNS)).toBe('узы');
  });

  it('недосказанное слово отдаёт прибавку обратно', () => {
    const only = { ...SIGNS, score: SIGNS.score.map((s, i) => (i === id('▁узо') || i === id('▁у') ? -99 : s)) };
    const root = hintsOf(['узо'], only, 2);
    const a = stepHint(root, id('▁'));
    const b = stepHint(a.at, id('у'));
    const c = stepHint(b.at, id('ы'));
    expect(a.score + b.score + c.score).toBe(0);
    expect(c.at).toBe(root);
  });
});
