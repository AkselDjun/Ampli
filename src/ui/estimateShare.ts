import type { Project } from '../core/types';
import type { EstimateShare } from '../core/links';
import type { Lib } from '../store/lib';
import { execContacts, execReqs, execTitle } from '../core/profile';
import { cabinetOf } from '../core/cabinet';
import { buildSpec } from '../core/spec';
import { calcAll } from '../core/calc';
import { tierMarkup, tierPriceNames, tierPrices } from '../core/tiers';
import { projectTotals } from '../core/totals';
import { priceBook } from '../core/refprices';

export function estimateShareOf(p: Project, lib: Pick<Lib, 'prices' | 'labor' | 'tiers' | 'brand'>, at: number): EstimateShare {
  const a = calcAll(p.lines, p.cfg, p);
  const spec = buildSpec(a).map(i => i.name);
  const book = priceBook([...spec, ...tierPriceNames(p)], lib.prices, lib.labor, p.market, p.address);
  const choice = lib.tiers.on && !p.deal;
  const names = choice ? tierPriceNames(p) : new Set(spec);
  const prices = Object.fromEntries(Object.entries(book.prices).filter(([n]) => names.has(n)));
  const [sale, safe, max] = tierPrices(prices, tierMarkup(lib.tiers.markup, p.deal));
  const company = execTitle(lib.brand);
  return { p, prices: sale, labor: book.labor, company, contacts: execContacts(lib.brand), at, ref: p.id, cab: cabinetOf(p, company, execReqs(lib.brand), p.pay ? projectTotals(a, p, sale, book.labor).total : undefined), ...(choice ? { tiers: [safe, max] } : {}) };
}
