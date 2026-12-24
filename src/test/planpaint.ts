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
