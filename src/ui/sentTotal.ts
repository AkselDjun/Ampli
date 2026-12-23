import type { Calc, Project } from '../core/types';
import type { Lib } from '../store/lib';
import { buildSpec } from '../core/spec';
import { priceBook } from '../core/refprices';
import { markPrices, tierMarkup } from '../core/tiers';
import { projectTotals } from '../core/totals';

export function sentTotal(p: Project, a: Calc, lib: Pick<Lib, 'prices' | 'labor' | 'tiers'>): number {
  const book = priceBook(buildSpec(a).map(i => i.name), lib.prices, lib.labor, p.market, p.address);
  return projectTotals(a, p, markPrices(book.prices, tierMarkup(lib.tiers.markup, p.deal)[0]), book.labor).total;
}
