import type { PlanPass, PlanWord } from '../core/planlabels';

export type Label = [text: string, x: number, y: number];

const H = 20;
const CH = 11;

export const page = (labels: Label[], turn: PlanPass['turn'] = 0, w = 1000, h = 1000): PlanPass => ({
  turn, w, h,
  lines: labels.map(([text, x, y]) => {
    let at = x;
    return text.split(' ').map((t): PlanWord => {
      const word = { t, x: at, y, w: t.length * CH, h: H };
      at += (t.length + 1) * CH;
      return word;
    });
  })
});

export const column = (texts: string[]): PlanPass => page(texts.map((t, i) => [t, 40 + (i % 2) * 400, 40 + i * 120]), 0, 1000, 5000);
