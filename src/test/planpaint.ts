import type { Rect } from '../core/roomplan';

export type Style = 'solid' | 'hollow';

export const ROOMS: Record<string, { at: [number, number]; box: Rect }> = {
  living: { at: [215, 150], box: [15, 15, 424, 394] },
  kitchen: { at: [580, 150], box: [436, 15, 724, 394] },
  child: { at: [865, 150], box: [736, 15, 985, 394] },
  bedroom: { at: [150, 520], box: [15, 406, 294, 705] },
  bath: { at: [410, 600], box: [306, 526, 514, 705] },
  wc: { at: [580, 600], box: [526, 526, 634, 705] }
};

const WALLS = [[0, 0, 1000, 0, 15], [0, 720, 1000, 720, 15], [0, 0, 0, 720, 15], [1000, 0, 1000, 720, 15], [430, 0, 430, 400, 6], [730, 0, 730, 400, 6], [0, 400, 1000, 400, 6], [300, 400, 300, 720, 6], [300, 520, 640, 520, 6], [520, 520, 520, 720, 6], [640, 520, 640, 720, 6]];
const HOLES = [[330, 385, 410, 415], [285, 420, 315, 500], [540, 385, 620, 415], [830, 385, 910, 415], [380, 505, 450, 535], [550, 505, 610, 535], [800, 700, 890, 740]];
const PANES = [[130, -15, 300, 15], [510, -15, 650, 15], [800, -15, 930, 15], [-15, 500, 15, 620]];
export const PAD = 60;

export function paint(style: Style, s = 1): { gray: Uint8Array; w: number; h: number } {
  const w = Math.round((1000 + PAD * 2) * s);
  const h = Math.round((720 + PAD * 2) * s);
  const gray = new Uint8Array(w * h).fill(250);
  const fill = (x1: number, y1: number, x2: number, y2: number, v: number) => {
    for (let y = Math.round((y1 + PAD) * s); y < Math.round((y2 + PAD) * s); y++) for (let x = Math.round((x1 + PAD) * s); x < Math.round((x2 + PAD) * s); x++) gray[y * w + x] = v;
  };
  for (const [x1, y1, x2, y2, t] of WALLS) fill(x1 - t, y1 - t, x2 + t, y2 + t, 30);
  if (style === 'hollow') for (const [x1, y1, x2, y2, t] of WALLS) fill(x1 - t + 3, y1 - t + 3, x2 + t - 3, y2 + t - 3, 250);
  for (const [x1, y1, x2, y2] of HOLES) fill(x1, y1, x2, y2, 250);
  for (const [x1, y1, x2, y2] of PANES) {
    fill(x1, y1, x2, y2, 30);
    fill(x1 + 2, y1 + 2, x2 - 2, y2 - 2, 250);
  }
  return { gray, w, h };
}

type Bar = [number, number, number, number, number];

const SLANT_WALLS: Bar[] = [[0, 0, 700, 0, 12], [700, 0, 1000, 300, 12], [1000, 300, 1000, 700, 12], [1000, 700, 0, 700, 12], [0, 700, 0, 0, 12], [400, 0, 400, 700, 6], [400, 350, 1000, 350, 6]];
const SLANT_HOLES: Bar[] = [[400, 150, 400, 230, 9], [400, 450, 400, 530, 9], [0, 200, 0, 380, 15]];
const SLANT_PANES: Bar[] = [[800, 100, 920, 220, 12], [600, 700, 800, 700, 12]];

export const SLANT_ROOMS: Record<string, { at: [number, number]; shape: number[] }> = {
  left: { at: [150, 300], shape: [12, 12, 394, 12, 394, 688, 12, 688] },
  corner: { at: [600, 200], shape: [406, 12, 695, 12, 988, 305, 988, 344, 406, 344] },
  below: { at: [700, 520], shape: [406, 356, 988, 356, 988, 688, 406, 688] }
};

export const spun = (deg: number) => (x: number, y: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [(x - 500) * Math.cos(a) - (y - 350) * Math.sin(a) + 700, (x - 500) * Math.sin(a) + (y - 350) * Math.cos(a) + 700];
};

export function paintSlanted(deg = 0, extra: Bar[] = []): { gray: Uint8Array; w: number; h: number } {
  const [w, h] = [1400, 1400];
  const gray = new Uint8Array(w * h).fill(250);
  const at = spun(deg);
  const bar = ([x1, y1, x2, y2, t]: Bar, v: number, cap: number) => {
    const [[ax, ay], [bx, by]] = [at(x1, y1), at(x2, y2)];
    const len = Math.hypot(bx - ax, by - ay);
    const [ux, uy] = [(bx - ax) / len, (by - ay) / len];
    const r = t + cap + 2;
    for (let y = Math.floor(Math.min(ay, by) - r); y <= Math.max(ay, by) + r; y++) for (let x = Math.floor(Math.min(ax, bx) - r); x <= Math.max(ax, bx) + r; x++) {
      const [dx, dy] = [x + 0.5 - ax, y + 0.5 - ay];
      const along = dx * ux + dy * uy;
      if (along >= -cap && along <= len + cap && Math.abs(dy * ux - dx * uy) <= t) gray[y * w + x] = v;
    }
  };
  for (const q of [...SLANT_WALLS, ...extra]) bar(q, 30, q[4]);
  for (const q of SLANT_HOLES) bar(q, 250, 0);
  for (const q of SLANT_PANES) {
    bar(q, 30, 0);
    bar([q[0], q[1], q[2], q[3], q[4] - 2], 250, -2);
  }
  return { gray, w, h };
}
