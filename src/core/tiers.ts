import type { Calc, Cfg, Project, SpecItem } from './types';
import { calcAll } from './calc';
import { buildSpec, estimate } from './spec';
import { grandTotal, laborEstimate } from './labor';
import type { LaborEstimate, WorkPrices } from './labor';
import type { Markup } from './links';

import { TIER_TITLE, tierCfg } from './deal';
import type { Deal, DealTier } from './deal';
import { extrasTotal, billExtras } from './changes';

export { tierCfg };

export type TierId = DealTier;

export interface TierDef {
  id: TierId;
  title: string;
  about: string;
}

export const TIERS: TierDef[] = [
  { id: 'base', title: TIER_TITLE.base, about: 'Щиток по нормам, ничего лишнего' },
  { id: 'safe', title: TIER_TITLE.safe, about: 'Плюс защита техники от скачков напряжения и грозы' },
  { id: 'max', title: TIER_TITLE.max, about: 'Плюс защита от возгорания проводки' }
];

export const PERKS = {
  vr: 'Реле напряжения: отключит щиток при скачке или обрыве нуля и сбережёт технику',
  spd: 'УЗИП: защита от импульсов при грозе и коммутациях в сети',
  afdd: 'УЗДП на розетках: отключит линию при искрении в проводке, снижает риск пожара',
  brand: 'Аппараты более высокого класса'
} as const;

export function cfgChanges(from: Cfg, to: Cfg): { field: 'vr' | 'spd' | 'afdd'; value: string }[] {
  const out: { field: 'vr' | 'spd' | 'afdd'; value: string }[] = [];
  if ((to.vr === 'on') !== (from.vr === 'on')) out.push({ field: 'vr', value: to.vr ?? '' });
  if ((to.spd === 'on') !== (from.spd === 'on')) out.push({ field: 'spd', value: to.spd ?? '' });
  const fa = from.afdd === 'sock' || from.afdd === 'all' ? from.afdd : 'off';
  const ta = to.afdd === 'sock' || to.afdd === 'all' ? to.afdd : 'off';
  if (fa !== ta) out.push({ field: 'afdd', value: ta });
  return out;
}

export interface TierItem {
  name: string;
  n: number;
  unit: string;
  sum: number | null;
}

export interface TierEstimate {
  def: TierDef;
  cfg: Cfg;
  calc: Calc;
  markup: number;
  prices: Record<string, number>;
  materials: number;
  works: number;
  total: number;
  missing: number;
  noPrice: number;
  onSite: number;
  delta: number;
  added: TierItem[];
  removed: TierItem[];
  perks: string[];
  le: LaborEstimate;
}

const r2 = (n: number): number => Math.round(n * 100) / 100;

export function markPrices(prices: Record<string, number>, markup: number): Record<string, number> {
  if (!markup) return prices;
  const out: Record<string, number> = {};
  Object.entries(prices).forEach(([n, v]) => { out[n] = r2(v * (1 + markup / 100)); });
  return out;
}

export type TierPrices = [Record<string, number>, Record<string, number>, Record<string, number>];

export const tierPrices = (prices: Record<string, number>, markup: Markup): TierPrices => [markPrices(prices, markup[0]), markPrices(prices, markup[1]), markPrices(prices, markup[2])];

const TIER_INDEX: Record<DealTier, 0 | 1 | 2> = { base: 0, safe: 1, max: 2 };

export function tierMarkup(markup: Markup, deal: Deal | undefined): Markup {
  const from = deal ? TIER_INDEX[deal.tier] : 0;
  return [markup[from], markup[Math.max(1, from)], markup[2]];
}

export const tierEstimates = (p: Project, prices: Record<string, number>, labor: WorkPrices, markup: Markup, skip?: ReadonlySet<string>): TierEstimate[] =>
  estimatesOf(p, tierPrices(prices, markup), labor, markup, i => markup[i] > markup[i - 1], skip);

export const tierSales = (p: Project, sales: TierPrices, labor: WorkPrices, skip?: ReadonlySet<string>): TierEstimate[] =>
  estimatesOf(p, sales, labor, [0, 0, 0], i => Object.keys(sales[i]).some(n => sales[i][n] > sales[i - 1][n]), skip);

function estimatesOf(p: Project, sales: TierPrices, labor: WorkPrices, markup: Markup, better: (i: number) => boolean, skip?: ReadonlySet<string>): TierEstimate[] {
  const out: TierEstimate[] = [];
  const extras = extrasTotal(billExtras(p));
  let baseSpec: SpecItem[] = [];
  TIERS.forEach((def, i) => {
    const cfg = tierCfg(p.cfg, def.id);
    const calc = calcAll(p.lines, cfg, p);
    const spec = buildSpec(calc);
    const mp = sales[i];
    const est = estimate(spec, mp, skip);
    const le = laborEstimate(calc, p.work, labor, skip);
    const materials = est.total;
    const prev = out[out.length - 1];
    const perks: string[] = [];
    if (prev) {
      cfgChanges(prev.cfg, cfg).forEach(ch => perks.push(PERKS[ch.field]));
      if (better(i)) perks.push(PERKS.brand);
    } else baseSpec = spec;
    const live = est.rows.filter(r => !r.off);
    const works = r2(le.total + extras);
    const total = grandTotal(materials, works);
    out.push({
      def, cfg, calc, markup: markup[i], prices: mp, materials, works, total, missing: est.missing,
      noPrice: live.filter(r => r.item.n !== null && r.price === null).length,
      onSite: live.filter(r => r.item.n === null).length,
      delta: prev ? r2(total - out[0].total) : 0,
      added: prev ? diffItems(baseSpec, spec, mp, skip) : [],
      removed: prev ? diffItems(spec, baseSpec, mp, skip) : [],
      perks, le
    });
  });
  return out.filter((t, i) => i === 0 || t.perks.length > 0);
}

function qtyByName(items: SpecItem[]): Map<string, { n: number; unit: string }> {
  const m = new Map<string, { n: number; unit: string }>();
  items.forEach(i => {
    if (i.n === null) return;
    const had = m.get(i.name);
    m.set(i.name, { n: (had?.n ?? 0) + i.n, unit: i.unit });
  });
  return m;
}

function diffItems(from: SpecItem[], to: SpecItem[], prices: Record<string, number>, skip?: ReadonlySet<string>): TierItem[] {
  const had = qtyByName(from);
  const res: TierItem[] = [];
  qtyByName(to).forEach((v, name) => {
    if (skip?.has(name)) return;
    const n = r2(v.n - (had.get(name)?.n ?? 0));
    if (n <= 0) return;
    const price = prices[name];
    res.push({ name, n, unit: v.unit, sum: price === undefined ? null : r2(price * n) });
  });
  return res;
}

export function tierPriceNames(p: Project): Set<string> {
  const names = new Set<string>();
  TIERS.forEach(def => {
    const cfg = tierCfg(p.cfg, def.id);
    buildSpec(calcAll(p.lines, cfg, p)).forEach(i => names.add(i.name));
  });
  return names;
}
