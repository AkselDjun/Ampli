import type { SpecItem } from './types';
import type { Found } from './shop';
import { buyCost, packsOf } from './shop';
import { fmt } from './format';

export type PlanId = 'best' | 'two' | 'one';

export interface PriceRow {
  item: SpecItem;
  found: Found[];
}

export interface BuyPlan {
  id: PlanId;
  shops: string[];
  total: number;
  over: number;
  n: number;
}

const POOL = 14;

export const takes = (o: Found): boolean => o.doubt !== 'price';

export const paid = (item: SpecItem, o: Found): number => (item.n === null ? 0 : buyCost(item, o));

export const pickFrom = (found: readonly Found[], shops: readonly string[] | null): Found | undefined =>
  found.find(o => takes(o) && (!shops || shops.includes(o.src)));

function sets(names: string[], size: number): string[][] {
  if (size === 1) return names.map(n => [n]);
  return names.flatMap((n, i) => names.slice(i + 1).map(m => [n, m]));
}

export function buyPlans(rows: readonly PriceRow[]): BuyPlan[] {
  const best = rows.map(r => pickFrom(r.found, null));
  const measure = (id: PlanId, shops: string[] | null): BuyPlan => {
    const used = new Set<string>();
    let total = 0;
    let base = 0;
    let n = 0;
    rows.forEach((r, i) => {
      const o = pickFrom(r.found, shops);
      const top = best[i];
      if (!o || !top) return;
      used.add(o.src);
      total += paid(r.item, o);
      base += paid(r.item, top);
      n += 1;
    });
    return { id, shops: [...used], total, over: Math.max(0, total - base), n };
  };
  const all = measure('best', null);
  if (!all.n) return [];
  const count = new Map<string, number>();
  rows.forEach(r => new Set(r.found.filter(takes).map(o => o.src)).forEach(s => count.set(s, (count.get(s) ?? 0) + 1)));
  const names = [...count].sort((a, b) => b[1] - a[1]).slice(0, POOL).map(([s]) => s);
  const top = (id: PlanId, size: number): BuyPlan => sets(names, size)
    .map(s => measure(id, s))
    .reduce((a, b) => (b.n > a.n || (b.n === a.n && b.total < a.total) ? b : a));
  const out = [all];
  if (all.shops.length > 2) out.push(top('two', 2));
  if (all.shops.length > 1) out.push(top('one', 1));
  return out;
}

export function shopLists(rows: readonly { item: SpecItem; chosen: Found | null }[]): string {
  const by = new Map<string, string[]>();
  rows.forEach(({ item, chosen }) => {
    if (!chosen) return;
    const packs = chosen.pack > 1 ? ', ' + packsOf(item, chosen) + ' уп. по ' + chosen.pack + ' ' + item.unit : '';
    const line = '- ' + chosen.name + ': ' + (item.qty.trim() || 'по месту') + packs + ', ' + fmt(chosen.whole, 2) + ' BYN' + (chosen.url ? '\n  ' + chosen.url : '');
    by.set(chosen.src, [...(by.get(chosen.src) ?? []), line]);
  });
  return [...by].map(([shop, lines]) => shop + '\n' + lines.join('\n')).join('\n\n');
}
