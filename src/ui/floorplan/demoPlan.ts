import type { PlanLevel } from '../../core/planpoints';
import type { Rect } from '../../core/roomplan';
import { blankLevel } from '../../core/floorplan';
import { storePlanImage } from './planImage';
import { seedLabels } from './roomLabels';

const PAD = 90;
const K = 1.4;
const W = 1000 + PAD * 2;
const H = 720 + PAD * 2;
const INK = '#23262b';
const PAPER = '#fff';

const WALLS: readonly [number, number, number, number, number][] = [
  [0, 0, 1000, 0, 30], [0, 720, 1000, 720, 30], [0, 0, 0, 720, 30], [1000, 0, 1000, 720, 30],
  [430, 0, 430, 400, 12], [730, 0, 730, 400, 12], [0, 400, 1000, 400, 12], [300, 400, 300, 720, 12],
  [300, 520, 640, 520, 12], [520, 520, 520, 720, 12], [640, 520, 640, 720, 12]
];
const DOORS: readonly [number, number, number, number][] = [
  [330, 400, 410, 400], [300, 420, 300, 500], [540, 400, 620, 400], [830, 400, 910, 400], [380, 520, 450, 520], [550, 520, 610, 520], [800, 720, 890, 720]
];
const WINDOWS: readonly [number, number, number, number][] = [[130, 0, 300, 0], [510, 0, 650, 0], [800, 0, 930, 0], [0, 500, 0, 620]];
const NAMES: readonly [string, string, number, number][] = [
  ['Гостиная', '15,5', 215, 200], ['Кухня', '10,9', 580, 200], ['Детская', '9,4', 865, 200], ['Спальня', '8,3', 150, 560],
  ['Ванная', '3,7', 410, 625], ['Туалет', '1,9', 580, 625], ['Прихожая', '13,8', 820, 590]
];

const unit = (v: number): number => ((v + PAD) / W) * 1000;

export const DEMO_AIM: Rect = [unit(446), unit(25), unit(714), unit(384)];

function draw(): HTMLCanvasElement | null {
  const cv = document.createElement('canvas');
  cv.width = W * K;
  cv.height = H * K;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.fillStyle = PAPER;
  g.fillRect(0, 0, cv.width, cv.height);
  g.scale(K, K);
  g.translate(PAD, PAD);
  const line = (x1: number, y1: number, x2: number, y2: number, w: number, color: string) => {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  };
  g.lineCap = 'square';
  for (const [x1, y1, x2, y2, w] of WALLS) line(x1, y1, x2, y2, w, INK);
  g.lineCap = 'butt';
  for (const [x1, y1, x2, y2] of DOORS) line(x1, y1, x2, y2, 34, PAPER);
  for (const [x1, y1, x2, y2] of WINDOWS) {
    line(x1, y1, x2, y2, 30, INK);
    line(x1 + (x1 === x2 ? 0 : 2), y1 + (y1 === y2 ? 0 : 2), x2 - (x1 === x2 ? 0 : 2), y2 - (y1 === y2 ? 0 : 2), 26, PAPER);
    line(x1, y1, x2, y2, 2, INK);
  }
  line(0, -45, 1000, -45, 1.5, INK);
  for (const x of [0, 1000]) line(x, -55, x, -35, 1.5, INK);
  g.fillStyle = INK;
  g.textAlign = 'center';
  g.font = '22px sans-serif';
  g.fillText('10,00', 500, -52);
  for (const [name, area, x, y] of NAMES) {
    g.fillText(name, x, y);
    g.fillText(area, x, y + 28);
  }
  return cv;
}

export async function demoLevel(id: string, name: string): Promise<PlanLevel> {
  const base: PlanLevel = { ...blankLevel(id, name, W / 100, H / 100) };
  const cv = draw();
  if (!cv) return base;
  const blob = await new Promise<Blob | null>(resolve => cv.toBlob(resolve, 'image/png'));
  if (!blob) return base;
  const img = await storePlanImage(new File([blob], 'plan.png', { type: 'image/png' }));
  seedLabels(img.img, NAMES.map(([said, , x, y]) => [said, unit(x), unit(y)]));
  return { ...base, ...img, cal: [unit(0), unit(-45), unit(1000), unit(-45), 10000] };
}
