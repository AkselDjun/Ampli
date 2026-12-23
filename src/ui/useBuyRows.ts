import { useEffect, useMemo, useState } from 'react';
import type { SpecItem } from '../core/types';
import type { Found, OfferIndex } from '../core/shop';
import { BRANDS, findOffers, indexOffers, unitPrice } from '../core/shop';
import type { BuyPlan, PlanId } from '../core/bestprice';
import { buyPlans, paid, pickFrom } from '../core/bestprice';
import type { ShopPrices } from '../core/shopprices';
import { loadShopPrices, loadShopsOff, saveShopsOff } from '../store/shopprices';
import type { Pick, Picks, PriceList } from '../store/pricelists';
import { loadPicks, savePicks } from '../store/pricelists';
import { keep, kept } from './keep';

const BRAND_KEY = 'ampli-shop-brand';
const PLAN_KEY = 'ampli-shop-plan';
const PLANS: readonly PlanId[] = ['best', 'two', 'one'];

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
  plans: BuyPlan[];
  plan: PlanId;
  setPlan: (v: PlanId) => void;
  shops: ShopPrices[];
  off: string[];
  toggleShop: (id: string) => void;
  brand: string;
  setBrand: (v: string) => void;
  choose: (item: string, offer: Pick | null) => void;
}

function rowOf(item: SpecItem, found: Found[], index: OfferIndex, picks: Picks, shops: string[] | null): BuyRow {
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
  return { item, found, chosen: pickFrom(found, shops) ?? null, off: false };
}

export function useBuyRows(items: SpecItem[], lists: PriceList[], open: boolean): Buy {
  const [picks, setPicks] = useState(loadPicks);
  const [brand, setBrandState] = useState(() => {
    const v = kept(BRAND_KEY);
    return BRANDS.includes(v) ? v : '';
  });
  const [shops, setShops] = useState<ShopPrices[]>([]);
  const [off, setOff] = useState(loadShopsOff);
  const [wish, setWish] = useState<PlanId>(() => PLANS.find(x => x === kept(PLAN_KEY)) ?? 'best');
  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    void loadShopPrices().then(v => {
      if (live) setShops(v);
    });
    return () => {
      live = false;
    };
  }, [open]);
  const index = useMemo(() => indexOffers([...lists.flatMap(l => l.offers), ...shops.filter(s => !off.includes(s.id)).flatMap(s => s.offers)]), [lists, shops, off]);
  const priced = useMemo(() => items.map(item => ({ item, found: findOffers(item, index, brand) })), [items, index, brand]);
  const plans = useMemo(() => buyPlans(priced), [priced]);
  const plan = plans.find(x => x.id === wish) ?? plans[0];
  const rows = useMemo(() => priced.map(r => rowOf(r.item, r.found, index, picks, plan && plan.id !== 'best' ? plan.shops : null)), [priced, index, picks, plan]);
  const setPlan = (v: PlanId) => {
    setWish(v);
    keep(PLAN_KEY, v);
  };
  const toggleShop = (id: string) => {
    const next = off.includes(id) ? off.filter(x => x !== id) : [...off, id];
    setOff(next);
    saveShopsOff(next);
  };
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
    total: rows.reduce((s, r) => s + (r.chosen ? paid(r.item, r.chosen) : 0), 0),
    matched: rows.filter(r => r.chosen).length,
    plans,
    plan: plan?.id ?? 'best',
    setPlan,
    shops,
    off,
    toggleShop,
    brand,
    setBrand,
    choose
  };
}
