import { useMemo } from 'react';
import type { Calc, Project } from '../core/types';
import { buildSpec } from '../core/spec';
import { tierPriceNames } from '../core/tiers';
import { priceBook } from '../core/refprices';
import type { PriceBook } from '../core/refprices';
import { useLib } from '../store/LibContext';

export function usePriceBook(p: Project, a: Calc): PriceBook {
  const { lib } = useLib();
  return useMemo(() => priceBook([...buildSpec(a).map(i => i.name), ...tierPriceNames(p)], lib.prices, lib.labor, p.market, p.address), [a, p, lib.prices, lib.labor]);
}
