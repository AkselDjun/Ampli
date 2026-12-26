import type { Kind } from './partname';
import type { Market, Region } from './types';

export interface RegionDef {
  id: Region;
  name: string;
  k: number;
}

export const REGIONS: readonly RegionDef[] = [
  { id: 'minsk', name: 'Минск', k: 1 },
  { id: 'center', name: 'Областной город', k: 0.85 },
  { id: 'town', name: 'Районный город', k: 0.75 },
  { id: 'village', name: 'Посёлок или деревня', k: 0.7 }
];

export const isRegion = (v: unknown): v is Region => REGIONS.some(r => r.id === v);

export const regionOf = (id: Region): RegionDef => REGIONS.find(r => r.id === id) ?? REGIONS[0];

export function normMarket(v: unknown): Market | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const x = v as Record<string, unknown>;
  const m: Market = {};
  if (x.ref === true) m.ref = true;
  if (isRegion(x.region)) m.region = x.region;
  return m.ref || m.region ? m : undefined;
}

const low = (s: string): string => s.toLowerCase().replace(/ё/g, 'е');

const KIND = '(?:ул|улица|пр|просп|пр-т|пр-кт|проспект|пер|переулок|бул|б-р|бульвар|пл|площадь|ш|шоссе|наб|набережная|тракт|проезд|пр-д)';
const STREET = new RegExp('(?<![а-я])' + KIND + '\\.?\\s*(?:[а-я]\\.\\s?)+(?=[а-я])', 'g');
const BEFORE_STREET = new RegExp('(?<![а-я])(?:[а-я]\\.\\s?)+(?=[а-я-]+\\s+' + KIND + '(?![а-я]))', 'g');

export function guessRegion(address: string): Region | undefined {
  const a = low(address).replace(STREET, ' ').replace(BEFORE_STREET, ' ');
  if (/(?<![а-я])минск(?![а-я])/.test(a)) return 'minsk';
  if (/(?<![а-я])(брест|витебск|гомель|гродно|могилев)(?![а-я])/.test(a)) return 'center';
  if (/(?<![а-я])(д|дер|аг|п|пос|гп|г\.\s?п|кп)\.\s?[а-я]|(?<![а-я])(деревня|агрогородок|поселок)(?![а-я])/.test(a)) return 'village';
  if (/(?<![а-я])(г\.\s?[а-я]|город(?![а-я]))/.test(a)) return 'town';
  return undefined;
}

export function cityOf(address: string): string {
  const m = address.match(/(?:^|[\s,])г\.\s?([А-ЯЁ][а-яё]+(?:-[А-ЯЁ][а-яё]+)?)/) ?? address.match(/(?<![А-Яа-яЁё])(Минск|Брест|Витебск|Гомель|Гродно|Могил[её]в)(?![а-яё])/);
  return m ? m[1] : '';
}

export interface Shop {
  id: string;
  name: string;
  site: string;
  city?: string;
  find?: string;
  kinds?: readonly Kind[];
}

export const SHOPS: Shop[] = [
  { id: 'onliner', name: 'Onliner', site: 'catalog.onliner.by', find: 'https://catalog.onliner.by/search?query=', kinds: ['breaker', 'rcbo', 'rcd', 'cable', 'wire', 'tube'] },
  { id: '21vek', name: '21vek', site: '21vek.by', find: 'https://www.21vek.by/search/?term=' },
  { id: 'shopby', name: 'shop.by', site: 'shop.by' },
  { id: 'mile', name: 'Mile', site: 'mile.by' },
  { id: 'wsd', name: 'wsd.by', site: 'wsd.by' },
  { id: 'ankron', name: 'ankron.by', site: 'ankron.by' },
  { id: 'mirelectriki', name: 'mirelectriki.by', site: 'mirelectriki.by' },
  { id: '220shop', name: '220shop.by', site: '220shop.by' },
  { id: 'ekk', name: 'ekk.by', site: 'ekk.by' },
  { id: 'oek', name: 'oek.by', site: 'oek.by' },
  { id: 'setlight', name: 'set-light.by', site: 'set-light.by' },
  { id: 'elemor', name: 'elemor.by', site: 'elemor.by' },
  { id: 'mapelectrika', name: 'mapelectrika.by', site: 'mapelectrika.by' },
  { id: '7amper', name: '7amper.by', site: '7amper.by', city: 'Брест' },
  { id: 'ksk', name: 'ksk.by', site: 'ksk.by', city: 'Гомель' }
];

export const OWN_SHOPS_MAX = 10;

export function shopSite(raw: string): string | null {
  const t = raw.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '').replace(/\.$/, '');
  if (t.length > 80 || !/^([a-z0-9а-яё](?:[a-z0-9а-яё-]*[a-z0-9а-яё])?\.)+[a-zа-я]{2,}$/.test(t)) return null;
  return t;
}

export const ownShop = (site: string): Shop => ({ id: 'own:' + site, name: site, site });

export function normShops(v: unknown): Shop[] {
  if (!Array.isArray(v)) return [];
  const out: Shop[] = [];
  for (const x of v) {
    const site = typeof x === 'string' ? shopSite(x) : (x && typeof x === 'object' ? shopSite(String((x as Shop).site ?? '')) : null);
    if (site && !out.some(o => o.site === site) && !SHOPS.some(o => o.site === site)) out.push(ownShop(site));
    if (out.length >= OWN_SHOPS_MAX) break;
  }
  return out;
}
