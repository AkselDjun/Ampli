import type { Calc, LineType } from './types';
import { fmtQty, plural, pn } from './format';
import { floorCalc } from './floor';
import { cableName } from './protection';
import { has, newMods, shieldCount } from './calc';
import { allCalcs } from './boards';
import { wallK } from './walls';

export type WorkKey = 'demolish' | 'box' | 'visit' | 'panel' | 'module' | 'chase' | 'cable' | 'socket' | 'switch' | 'light' | 'power' | 'weak' | 'weakCable' | 'floor';

export interface WorkDef {
  key: WorkKey;
  name: string;
  unit: string;
  hint: string;
}

export const WORKS: WorkDef[] = [
  { key: 'demolish', name: 'Демонтаж старой проводки', unit: 'точка', hint: 'старые розетки, выключатели и светильники, укажите вручную' },
  { key: 'panel', name: 'Установка корпуса щитка', unit: 'шт', hint: 'по числу корпусов в спецификации' },
  { key: 'module', name: 'Сборка щитка', unit: 'мод.', hint: 'по числу модулей новых аппаратов' },
  { key: 'chase', name: 'Штроба', unit: 'м', hint: 'при скрытой прокладке равна длине кабелей' },
  { key: 'cable', name: 'Прокладка кабеля', unit: 'м', hint: 'длины групп без запаса, как в акте скрытых работ' },
  { key: 'box', name: 'Установка распаечной коробки', unit: 'шт', hint: 'укажите вручную' },
  { key: 'socket', name: 'Установка розетки', unit: 'точка', hint: 'по приборам розеточных групп' },
  { key: 'switch', name: 'Установка выключателя', unit: 'точка', hint: 'укажите вручную' },
  { key: 'light', name: 'Подключение светильника', unit: 'точка', hint: 'по приборам групп освещения' },
  { key: 'power', name: 'Подключение силового прибора', unit: 'шт', hint: 'плита, бойлер, кондиционер' },
  { key: 'floor', name: 'Монтаж тёплого пола с терморегулятором', unit: 'м²', hint: 'площадь из раздела «Тёплый пол»' },
  { key: 'weak', name: 'Установка слаботочной розетки', unit: 'точка', hint: 'интернет и ТВ из раздела «Слаботочка»' },
  { key: 'weakCable', name: 'Прокладка слаботочного кабеля', unit: 'м', hint: 'UTP, коаксиальный и домофонный кабель без запаса' },
  { key: 'visit', name: 'Выезд и диагностика', unit: 'шт', hint: 'укажите вручную' }
];

export { WALLS, wallK } from './walls';

export const WALL_WORKS: readonly WorkKey[] = ['chase', 'box', 'socket', 'switch'];

export const WORK_SKIP = 'w:';

export const WORK_KEYS: WorkKey[] = WORKS.map(w => w.key);

export const isWorkKey = (k: unknown): k is WorkKey => typeof k === 'string' && (WORK_KEYS as string[]).includes(k);

export type WorkQty = Partial<Record<WorkKey, number>>;
export type WorkPrices = Partial<Record<WorkKey, number>>;

export function normWork(o: unknown): WorkQty {
  const out: WorkQty = {};
  if (!o || typeof o !== 'object') return out;
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    const n = pn(v, NaN);
    if (isWorkKey(k) && isFinite(n) && n >= 0) out[k] = Math.round(n * 100) / 100;
  }
  return out;
}

export function cableMetres(a: Calc): Map<string, number> {
  const out = new Map<string, number>();
  allCalcs(a).forEach(q => q.rows.forEach(x => {
    if (!x.r.empty && x.r.In && !has(x.l, 'cab')) out.set(cableName(x.r), (out.get(cableName(x.r)) ?? 0) + x.r.cable);
  }));
  return out;
}

export function autoQty(a: Calc): Record<WorkKey, number> {
  const [first, ...rest] = allCalcs(a).map(panelQty);
  rest.forEach(q => WORK_KEYS.forEach(k => { first[k] = Math.round((first[k] + q[k]) * 100) / 100; }));
  const cable = Array.from(cableMetres(a).values()).reduce((s, m) => s + Math.ceil(m), 0);
  return { ...first, cable, chase: first.chase + (a.c.method === 'wall' ? cable : 0) };
}

function panelQty(a: Calc): Record<WorkKey, number> {
  const groups = a.rows.filter(x => !x.r.empty && x.r.In);
  const weakM = (a.weak?.cables ?? []).reduce((s, c) => s + Math.ceil(c.m), 0);
  const points = (t: LineType): number =>
    a.rows
      .filter(x => x.l.type === t)
      .reduce((s, x) => s + x.l.apps.filter(ap => pn(ap.w, 0) > 0).reduce((q, ap) => q + Math.max(1, Math.round(pn(ap.n, 1))), 0), 0);
  const points1 = (x: Calc['rows'][number]): number => x.l.apps.filter(ap => pn(ap.w, 0) > 0).reduce((q, ap) => q + Math.max(1, Math.round(pn(ap.n, 1))), 0);
  return {
    demolish: 0,
    box: 0,
    visit: 0,
    panel: groups.length && !a.c.haveBox ? shieldCount(a) : 0,
    module: groups.length ? newMods(a) : 0,
    chase: a.c.method === 'wall' ? weakM : 0,
    cable: 0,
    socket: a.rows.some(x => x.l.type === 'socket' && x.r.sockets > 0) ? a.rows.reduce((s, x) => s + (x.l.type === 'socket' ? (x.r.sockets || points1(x)) : 0), 0) : points('socket'),
    switch: 0,
    light: points('light'),
    power: points('power'),
    floor: Math.round((a.floor ?? []).reduce((s, r) => s + floorCalc(r).area, 0) * 10) / 10,
    weak: a.weak ? a.weak.count.lan + a.weak.count.tv : 0,
    weakCable: weakM
  };
}

export interface WorkRow {
  def: WorkDef;
  qty: number;
  auto: number;
  manual: boolean;
  price: number | null;
  k: number;
  rate: number | null;
  sum: number | null;
}

export interface LaborEstimate {
  rows: WorkRow[];
  total: number;
  priced: boolean;
}

const r2 = (v: number): number => Math.round(v * 100) / 100;

export function laborEstimate(a: Calc, qty: WorkQty | undefined, prices: WorkPrices, skip?: ReadonlySet<string>): LaborEstimate {
  const auto = autoQty(a);
  const wk = wallK(a.c.walls);
  let total = 0;
  const rows = WORKS.map(def => {
    const manual = qty?.[def.key] !== undefined;
    const q = skip?.has(WORK_SKIP + def.key) ? 0 : manual ? (qty?.[def.key] as number) : auto[def.key];
    const price = prices[def.key] ?? null;
    const k = WALL_WORKS.includes(def.key) ? wk : 1;
    const rate = price === null ? null : r2(price * k);
    const sum = rate !== null && q > 0 ? r2(rate * q) : null;
    if (sum !== null) total += sum;
    return { def, qty: q, auto: auto[def.key], manual, price, k, rate, sum };
  });
  return { rows, total: r2(total), priced: rows.some(r => r.price !== null) };
}

export const grandTotal = (materials: number, works: number): number => r2(materials + works);

export const unitQty = (q: number, unit: string): string => {
  const n = fmtQty(q);
  if (unit !== 'точка') return n + ' ' + unit;
  return n + ' ' + (q % 1 ? 'точки' : plural(q, ['точка', 'точки', 'точек']));
};
