export const backoffMs = (fails: number, base: number, max: number, rnd: () => number = Math.random): number =>
  Math.round(Math.min(max, base * 2 ** Math.max(0, fails - 1)) * (0.75 + rnd() * 0.25));
