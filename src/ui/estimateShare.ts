import type { Project } from '../core/types';
import type { EstimateShare } from '../core/links';
import type { Lib } from '../store/lib';
import { execContacts, execReqs, execTitle } from '../core/profile';
import { cabinetOf } from '../core/cabinet';
import { buildSpec } from '../core/spec';
import { calcAll } from '../core/calc';
import { markPrices, tierMarkup, tierPriceNames } from '../core/tiers';
import { priceBook } from '../core/refprices';

export function estimateShareOf(p: Project, lib: Pick<Lib, 'prices' | 'labor' | 'tiers' | 'brand'>, at: number): EstimateShare {
  const spec = buildSpec(calcAll(p.lines, p.cfg, p)).map(i => i.name);
  const book = priceBook([...spec, ...tierPriceNames(p)], lib.prices, lib.labor, p.market, p.address);
  const names = lib.tiers.on ? tierPriceNames(p) : new Set(spec);
  const prices = Object.fromEntries(Object.entries(book.prices).filter(([n]) => names.has(n)));
  const sale = lib.tiers.on ? prices : markPrices(prices, tierMarkup(lib.tiers.markup, p.deal)[0]);
  const company = execTitle(lib.brand);
  return { p, prices: sale, labor: book.labor, company, contacts: execContacts(lib.brand), at, ref: p.id, cab: cabinetOf(p, company, execReqs(lib.brand)), ...(lib.tiers.on ? { tiers: lib.tiers.markup } : {}) };
}
