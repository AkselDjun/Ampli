import type { Source } from './shopcards.mjs';

export type Goods = [name: string, price: number, path: string][];

export interface ShopDay {
  id: string;
  base: string;
  at: string;
  goods: Goods;
}

export interface CollectOptions {
  load?: (url: string) => Promise<string>;
  pause?: number;
  perPath?: number;
  perShop?: number;
}

export function collectShop(source: Source, options?: CollectOptions): Promise<{ goods: Goods; notes: string[]; pages: number }>;
export function mergeShops(old: { shops?: ShopDay[] } | null, now: Omit<ShopDay, 'at'>[], today: string): { v: number; shops: ShopDay[] };
