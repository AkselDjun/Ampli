import type { Calc, Project } from './types';
import type { WorkPrices, LaborEstimate } from './labor';
import { buildSpec, estimate } from './spec';
import { grandTotal, laborEstimate } from './labor';
import { dropSet } from './deal';
import { billExtras, extrasTotal } from './changes';

const r2 = (v: number): number => Math.round(v * 100) / 100;

export interface ProjectTotals {
  materials: number;
  works: number;
  extras: number;
  total: number;
  le: LaborEstimate;
}

export function projectTotals(a: Calc, p: Project, prices: Record<string, number>, labor: WorkPrices): ProjectTotals {
  const skip = dropSet(p.deal);
  const materials = estimate(buildSpec(a), prices, skip).total;
  const le = laborEstimate(a, p.work, labor, skip);
  const extras = extrasTotal(billExtras(p));
  const works = r2(le.total + extras);
  return { materials, works, extras, total: grandTotal(materials, works), le };
}
