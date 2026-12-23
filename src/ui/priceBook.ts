import { useMemo } from 'react';
import type { Calc, Project } from '../core/types';
import { buildSpec } from '../core/spec';
import { markPrices, tierMarkup, tierPriceNames } from '../core/tiers';
import { priceBook } from '../core/refprices';
import type { PriceBook } from '../core/refprices';
import { useLib } from '../store/LibContext';

export interface SaleBook extends PriceBook {
  sale: Record<string, number>;
  markup: number;
}

export function usePriceBook(p: Project, a: Calc): SaleBook {
  const { lib } = useLib();
  return useMemo(() => {
    const book = priceBook([...buildSpec(a).map(i => i.name), ...tierPriceNames(p)], lib.prices, lib.labor, p.market, p.address);
    const markup = tierMarkup(lib.tiers.markup, p.deal)[0];
    return { ...book, sale: markPrices(book.prices, markup), markup };
  }, [a, p, lib.prices, lib.labor, lib.tiers.markup]);
}
