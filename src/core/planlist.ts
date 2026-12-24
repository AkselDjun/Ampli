import type { Line } from './types';
import type { CableWay, PlanLevel, PlanMark, SitePlan } from './planpoints';
import { pointH, wayOf } from './floorplan';
import { fmt, plural } from './format';

export const WAY_NAME: Record<CableWay, string> = { ceil: 'по потолку', wall: 'вдоль стен', floor: 'по полу' };
const WAY_LONG: Record<CableWay, string> = { ceil: 'по потолку со спусками к точкам', wall: 'вдоль стен под потолком', floor: 'по полу с подъёмами к точкам' };

export function waysText(plan: SitePlan, lines: Line[]): string {
  const used = new Set(lines.filter(l => l.byPlan).map(l => wayOf(plan, l)));
  return (['ceil', 'wall', 'floor'] as const).filter(w => used.has(w)).map(w => WAY_LONG[w]).join(', ');
}

export interface PlanItem {
  k: PlanMark;
  pts: number;
  n: number;
  h: number | null;
  labels: string[];
}

const ORDER: readonly PlanMark[] = ['s', 'w', 'l', 'o'];
const NAME: Record<PlanMark, [string, string, string]> = {
  s: ['розетка', 'розетки', 'розеток'],
  w: ['выключатель', 'выключателя', 'выключателей'],
  l: ['светильник', 'светильника', 'светильников'],
  o: ['вывод кабеля', 'вывода кабеля', 'выводов кабеля']
};
const OF: Record<PlanMark, string> = { s: 'розеток', w: 'выключателей', l: 'светильников', o: 'выводов' };

export function planItems(lv: PlanLevel, line: string): PlanItem[] {
  const out = new Map<string, PlanItem>();
  lv.pts.filter(p => p.line === line).forEach(p => {
    const h = pointH(p);
    const key = p.k + ':' + h;
    const x = out.get(key) ?? { k: p.k, pts: 0, n: 0, h, labels: [] };
    x.pts += 1;
    x.n += p.n ?? 1;
    if (p.t?.trim()) x.labels.push(p.t.trim());
    out.set(key, x);
  });
  return [...out.values()].sort((a, b) => ORDER.indexOf(a.k) - ORDER.indexOf(b.k) || (a.h ?? Infinity) - (b.h ?? Infinity));
}

const where = (h: number | null): string => (h === null ? 'на потолке' : h === 0 ? 'у пола' : fmt(h / 10, h % 10 ? 1 : 0) + ' см от пола');

export function itemText(x: PlanItem): string {
  const frames = x.k !== 'l' && x.n > x.pts ? ' в ' + x.pts + ' ' + plural(x.pts, ['рамке', 'рамках', 'рамках']) : '';
  const count = (x.n === 1 ? '' : x.n + ' ') + plural(x.n, NAME[x.k]) + frames;
  return count + ', ' + where(x.h) + (x.labels.length ? ' (' + x.labels.join(', ') + ')' : '');
}

export function planTotals(lv: PlanLevel): string {
  return ORDER.map(k => ({ k, n: lv.pts.filter(p => p.k === k).reduce((s, p) => s + (p.n ?? 1), 0) })).filter(x => x.n > 0).map(x => OF[x.k] + ' ' + x.n).join(', ');
}

export interface LabelSpot {
  x: number;
  y: number;
  at: 'middle' | 'start' | 'end';
}

type Box = [left: number, top: number, right: number, bottom: number];

const GLYPH_W = 0.6;
const GLYPH_H = 0.74;
const over = (a: Box, b: Box): number => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

export function labelSpots(marks: { x: number; y: number; text?: string }[], mark: number, size: number, w: number, h: number): LabelSpot[] {
  const half = mark / 2;
  const cap = size * GLYPH_H;
  const gap = size * 0.12;
  const taken = marks.map((m): Box => [m.x - half, m.y - half, m.x + half, m.y + half]);
  return marks.map((m, i) => {
    const text = (m.text?.length ?? 0) * size * GLYPH_W;
    const mid = m.y + cap / 2;
    const spots: [LabelSpot, number][] = [
      [{ x: m.x, y: m.y + half + gap + cap, at: 'middle' }, m.x - text / 2],
      [{ x: m.x + half + gap, y: mid, at: 'start' }, m.x + half + gap],
      [{ x: m.x - half - gap, y: mid, at: 'end' }, m.x - half - gap - text],
      [{ x: m.x, y: m.y - half - gap, at: 'middle' }, m.x - text / 2]
    ];
    let best = spots[0][0];
    let least = Infinity;
    let box: Box | null = null;
    spots.forEach(([spot, left]) => {
      const b: Box = [left, spot.y - cap, left + text, spot.y];
      const cost = taken.reduce((s, t, j) => (j === i ? s : s + over(b, t)), 0) + text * cap - over(b, [0, 0, w, h]);
      if (cost < least - 0.01) {
        least = cost;
        best = spot;
        box = b;
      }
    });
    if (text && box) taken.push(box);
    return best;
  });
}
