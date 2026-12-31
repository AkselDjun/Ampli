import type { Project } from '../core/types';
import type { TierId } from '../core/tiers';
import type { Lib } from '../store/lib';
import { calcAll } from '../core/calc';
import { billExtras, extrasTotal } from '../core/changes';
import { grandTotal, laborEstimate } from '../core/labor';
import { buildSpec, estimate } from '../core/spec';
import { tierSales } from '../core/tiers';
import { estimateShareOf } from './estimateShare';

export function offerTotal(p: Project, lib: Pick<Lib, 'prices' | 'labor' | 'tiers' | 'brand'>, tier: TierId, drop: readonly string[]): number {
  const s = estimateShareOf(p, lib, 0);
  const off = new Set(drop);
  const own = s.tiers ? tierSales(p, [s.prices, ...s.tiers], s.labor, off).find(t => t.def.id === tier) : undefined;
  const a = own ? own.calc : calcAll(p.lines, p.cfg, p);
  const materials = estimate(buildSpec(a), own ? own.prices : s.prices, off).total;
  return grandTotal(materials, grandTotal(laborEstimate(a, p.work, s.labor, off).total, extrasTotal(billExtras(p))));
}
