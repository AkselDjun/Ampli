import type { ShopPrices } from '../core/shopprices';
import { readShopPrices } from '../core/shopprices';

const URL_PATH = 'prices/shops.json';
const SIZE_MAX = 8_000_000;
const OFF_KEY = 'ampli-shop-off';

export async function loadShopPrices(): Promise<ShopPrices[]> {
  try {
    const res = await fetch(URL_PATH);
    if (!res.ok) return [];
    const text = await res.text();
    return text.length > SIZE_MAX ? [] : readShopPrices(JSON.parse(text), Date.now());
  } catch (e) {
    void e;
    return [];
  }
}

export function loadShopsOff(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(OFF_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch (e) {
    void e;
    return [];
  }
}

export function saveShopsOff(ids: string[]): void {
  try {
    localStorage.setItem(OFF_KEY, JSON.stringify(ids));
  } catch (e) {
    void e;
  }
}
