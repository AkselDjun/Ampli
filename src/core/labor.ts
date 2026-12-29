import type { Walls } from './walls';
import type { Calc, LineType, Row } from './types';
import { fmtQty, plural, pn, round2 } from './format';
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
  { key: 'chase', name: 'Штроба', unit: 'м', hint: 'при скрытой прокладке равна длине кабелей, с планом квартиры только участки по стенам' },
  { key: 'cable', name: 'Прокладка кабеля', unit: 'м', hint: 'длины групп без запаса, как в акте скрытых работ' },
  { key: 'box', name: 'Установка распаечной коробки', unit: 'шт', hint: 'по плану, без плана укажите вручную' },
  { key: 'socket', name: 'Установка розетки', unit: 'точка', hint: 'по плану или по приборам розеточных групп' },
  { key: 'switch', name: 'Установка выключателя', unit: 'точка', hint: 'по плану, без плана укажите вручную' },
  { key: 'light', name: 'Подключение светильника', unit: 'точка', hint: 'по плану или по приборам групп освещения' },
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

const ROUND_UP = 0.1;

function offWall({ l, r }: Row): number {
  const ch = l.byPlan?.ch;
  if (ch === undefined || r.empty || !r.In || has(l, 'cab')) return 0;
  const br = l.byPlan?.br ?? [];
  const all = pn(l.len, 0) + br.reduce((s, m) => s + m, 0);
  return all - ch > ROUND_UP * (br.length + 1) ? r.cable * (1 - ch / all) : 0;
}

export const offWalls = (a: Calc): number => allCalcs(a).flatMap(q => q.rows).reduce((s, x) => s + offWall(x), 0);

export function autoQty(a: Calc): Record<WorkKey, number> {
  const [first, ...rest] = allCalcs(a).map(panelQty);
  rest.forEach(q => WORK_KEYS.forEach(k => { first[k] = Math.round((first[k] + q[k]) * 100) / 100; }));
  const metres = [...cableMetres(a).values()];
  const cable = metres.reduce((s, m) => s + Math.ceil(m), 0);
  const off = offWalls(a);
  const chase = off > 0 ? Math.ceil(Math.round((metres.reduce((s, m) => s + m, 0) - off) * 100) / 100) : cable;
  return { ...first, cable, chase: first.chase + (a.c.method === 'wall' ? chase : 0) };
}

function panelQty(a: Calc): Record<WorkKey, number> {
  const groups = a.rows.filter(x => !x.r.empty && x.r.In);
  const weakM = (a.weak?.cables ?? []).reduce((s, c) => s + Math.ceil(c.m), 0);
  const points1 = (x: Row): number => x.l.apps.filter(ap => pn(ap.w, 0) > 0).reduce((q, ap) => q + Math.max(1, Math.round(pn(ap.n, 1))), 0);
  const own = a.rows.filter(x => !x.l.byPlan);
  const drawn = a.rows.flatMap(x => (x.l.byPlan ? [{ t: x.l.type, ...x.l.byPlan }] : []));
  const points = (t: LineType): number => own.filter(x => x.l.type === t).reduce((s, x) => s + points1(x), 0);
  const plan = (f: (r: (typeof drawn)[number]) => number): number => drawn.reduce((s, r) => s + f(r), 0);
  return {
    demolish: 0,
    box: plan(r => (r.box ? 1 : 0)),
    visit: 0,
    panel: groups.length && !a.c.haveBox ? shieldCount(a) : 0,
    module: groups.length ? newMods(a) : 0,
    chase: a.c.method === 'wall' ? weakM : 0,
    cable: 0,
    socket: own.reduce((s, x) => s + (x.l.type === 'socket' ? (x.r.sockets || points1(x)) : 0), 0) + plan(r => (r.t === 'power' ? 0 : r.s + (r.t === 'socket' ? r.o : 0))),
    switch: plan(r => r.w),
    light: points('light') + plan(r => r.l + (r.t === 'light' ? r.o : 0)),
    power: points('power') + plan(r => (r.t === 'power' ? r.s + r.o : 0)),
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

export function laborRows(auto: Record<WorkKey, number>, walls: Walls, qty: WorkQty | undefined, prices: WorkPrices, skip?: ReadonlySet<string>): LaborEstimate {
  const wk = wallK(walls);
  let total = 0;
  const rows = WORKS.map(def => {
    const manual = qty?.[def.key] !== undefined;
    const q = skip?.has(WORK_SKIP + def.key) ? 0 : manual ? (qty?.[def.key] as number) : auto[def.key];
    const price = prices[def.key] ?? null;
    const k = WALL_WORKS.includes(def.key) ? wk : 1;
    const rate = price === null ? null : round2(price * k);
    const sum = rate !== null && q > 0 ? round2(rate * q) : null;
    if (sum !== null) total += sum;
    return { def, qty: q, auto: auto[def.key], manual, price, k, rate, sum };
  });
  return { rows, total: round2(total), priced: rows.some(r => r.price !== null) };
}

export const laborEstimate = (a: Calc, qty: WorkQty | undefined, prices: WorkPrices, skip?: ReadonlySet<string>): LaborEstimate => laborRows(autoQty(a), a.c.walls, qty, prices, skip);

export const grandTotal = (materials: number, works: number): number => round2(materials + works);

export const unitQty = (q: number, unit: string): string => {
  const n = fmtQty(q);
  if (unit !== 'точка') return n + ' ' + unit;
  return n + ' ' + (q % 1 ? 'точки' : plural(q, ['точка', 'точки', 'точек']));
};
