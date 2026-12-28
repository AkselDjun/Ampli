import type { Swing } from './planpoints';
import type { Hole } from './planfind';

export interface Shade {
  w: number;
  h: number;
  px: Uint8Array;
}

const RAD = Math.PI / 180;
const TURNS = Array.from({ length: 17 }, (_x, i) => (15 + i * 5) * RAD);
const LONG = [0.82, 0.9, 0.98];
const BARE_MAX = 72 * RAD;
const SIDE_PX = 5;
const DARKER = 14;
const LEAF_SURE = 0.8;
const ARC_SURE = 0.65;
const LEAD = 0.12;
const SHORT_PX = 14;
const ARC_SAYS = 0.35;

function lined({ w, h, px }: Shade, x: number, y: number, nx: number, ny: number): boolean {
  const at = (k: number): number => {
    const [i, j] = [Math.round(x + nx * k), Math.round(y + ny * k)];
    return i < 0 || j < 0 || i >= w || j >= h ? 255 : px[j * w + i];
  };
  const mid = Math.min(at(-1), at(0), at(1));
  return mid < Math.min(at(-SIDE_PX), at(SIDE_PX)) - DARKER;
}

function scoreOf(s: Shade, x: number, y: number, [ux, uy]: readonly [number, number], [vx, vy]: readonly [number, number], len: number): number {
  const spot = (a: number): [number, number] => [ux * Math.cos(a) + vx * Math.sin(a), uy * Math.cos(a) + vy * Math.sin(a)];
  let best = 0;
  for (const turn of TURNS) {
    const [dx, dy] = spot(turn);
    let [n, on] = [0, 0];
    for (let t = len * 0.2; t <= len * 0.8; t += 1.5) {
      n++;
      if (lined(s, x + dx * t, y + dy * t, -dy, dx)) on++;
    }
    const leaf = on / n;
    if (leaf < ARC_SURE) continue;
    for (const k of LONG) {
      let [m, hit] = [0, 0];
      const r = len * k;
      for (let a = 0.12 * turn; a <= turn * 0.92; a += 1.5 / r) {
        const [ax, ay] = spot(a);
        m++;
        if (lined(s, x + ax * r, y + ay * r, ax, ay)) hit++;
      }
      const arc = m ? hit / m : 0;
      const got = arc > ARC_SURE ? leaf + arc * ARC_SAYS : leaf >= LEAF_SURE && turn <= BARE_MAX ? leaf : 0;
      best = Math.max(best, got);
    }
  }
  return best;
}

export function leafOf(s: Shade, q: Hole): Exclude<Swing, 0> | undefined {
  if (q.k !== 'door' || q.len < SHORT_PX) return undefined;
  const list = ([1, 2, 3, 4] as const).map(o => {
    const end = (o - 1) % 2 ? 1 : -1;
    const side = o > 2 ? -1 : 1;
    const along = [-q.ux * end, -q.uy * end] as const;
    const out = [-q.uy * side, q.ux * side] as const;
    let best = 0;
    for (const a of [-0.06, 0, 0.06]) for (const b of [0, 0.5, 0.9]) {
      const [t, d] = [end * q.len * (0.5 + a), q.thick * b];
      best = Math.max(best, scoreOf(s, q.x + q.ux * t + out[0] * d, q.y + q.uy * t + out[1] * d, along, out, q.len));
    }
    return { o, best };
  }).sort((a, b) => b.best - a.best);
  return list[0].best > 0 && list[0].best - list[1].best >= LEAD ? list[0].o : undefined;
}
