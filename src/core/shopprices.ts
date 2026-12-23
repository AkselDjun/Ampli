import type { Offer } from './shop';
import { SHOPS } from './market';

export interface ShopPrices {
  id: string;
  name: string;
  at: string;
  offers: Offer[];
}

export const PRICES_DAYS = 14;
const GOODS_MAX = 10000;
const NAME_MAX = 200;
const PATH_MAX = 400;
const DAY = 86400000;

const isGood = (g: unknown): g is [string, number, string] =>
  Array.isArray(g) && typeof g[0] === 'string' && g[0].length > 0 && g[0].length <= NAME_MAX
  && typeof g[1] === 'number' && Number.isFinite(g[1]) && g[1] > 0
  && typeof g[2] === 'string' && g[2].length <= PATH_MAX && /^\/(?!\/)/.test(g[2]);

const SITE_WWW: readonly string[] = ['21vek', 'ekk'];

export function readShopPrices(data: unknown, now: number): ShopPrices[] {
  const shops = data && typeof data === 'object' ? (data as { shops?: unknown }).shops : null;
  if (!Array.isArray(shops)) return [];
  return shops.flatMap((raw: unknown) => {
    if (!raw || typeof raw !== 'object') return [];
    const { id, at, goods } = raw as { id?: unknown; at?: unknown; goods?: unknown };
    const shop = SHOPS.find(s => s.id === id);
    if (!shop || typeof at !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(at) || !Array.isArray(goods)) return [];
    const age = now - Date.parse(at);
    if (!(age < PRICES_DAYS * DAY)) return [];
    const base = 'https://' + (SITE_WWW.includes(shop.id) ? 'www.' : '') + shop.site;
    const offers = goods.slice(0, GOODS_MAX).filter(isGood).map(([name, price, path]) => ({ name, price, src: shop.name, url: base + path }));
    return offers.length ? [{ id: shop.id, name: shop.name, at, offers }] : [];
  });
}
