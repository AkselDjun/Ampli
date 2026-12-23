import { useMemo, useState } from 'react';
import type { SpecItem } from '../core/types';
import type { Found, OfferIndex } from '../core/shop';
import { BRANDS, findOffers, indexOffers, unitPrice } from '../core/shop';
import type { Pick, Picks, PriceList } from '../store/pricelists';
import { loadPicks, savePicks } from '../store/pricelists';
import { keep, kept } from './keep';

const BRAND_KEY = 'ampli-shop-brand';

export interface BuyRow {
  item: SpecItem;
  found: Found[];
  chosen: Found | null;
  off: boolean;
}

export interface Buy {
  rows: BuyRow[];
  index: OfferIndex;
  priced: boolean;
  total: number;
  matched: number;
  brand: string;
  setBrand: (v: string) => void;
  choose: (item: string, offer: Pick | null) => void;
}

function rowOf(item: SpecItem, index: OfferIndex, brand: string, picks: Picks): BuyRow {
  const found = findOffers(item, index, brand);
  const pick = item.name in picks ? picks[item.name] : undefined;
  if (pick === null) return { item, found, chosen: null, off: true };
  if (pick) {
    const same = index.all.filter(e => e.offer.name === pick.name);
    const hit = same.find(e => e.offer.src === pick.src) ?? same[0];
    if (hit) {
      const chosen = unitPrice(item, hit.offer);
      const listed = found.find(o => o.name === chosen.name && o.src === chosen.src);
      return { item, found: listed ? found : [chosen, ...found], chosen: listed ?? chosen, off: false };
    }
  }
  return { item, found, chosen: found[0] ?? null, off: false };
}

export function useBuyRows(items: SpecItem[], lists: PriceList[]): Buy {
  const [picks, setPicks] = useState(loadPicks);
  const [brand, setBrandState] = useState(() => {
    const v = kept(BRAND_KEY);
    return BRANDS.includes(v) ? v : '';
  });
  const index = useMemo(() => indexOffers(lists.flatMap(l => l.offers)), [lists]);
  const rows = useMemo(() => items.map(item => rowOf(item, index, brand, picks)), [items, index, brand, picks]);
  const setBrand = (v: string) => {
    setBrandState(v);
    keep(BRAND_KEY, v);
  };
  const choose = (item: string, offer: Pick | null) => {
    const { [item]: _, ...rest } = picks;
    void _;
    const next = { ...rest, [item]: offer && { src: offer.src, name: offer.name } };
    setPicks(next);
    savePicks(next);
  };
  return {
    rows,
    index,
    priced: index.all.length > 0,
    total: rows.reduce((s, r) => s + (r.chosen && r.item.n !== null ? r.chosen.price * r.item.n : 0), 0),
    matched: rows.filter(r => r.chosen).length,
    brand,
    setBrand,
    choose
  };
}
