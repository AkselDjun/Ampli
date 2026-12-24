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
