import type { WorkKey, WorkPrices } from './labor';
import type { Market, Region } from './types';
import { guessRegion, regionOf } from './market';
import { round2 } from './format';

export const REF_AT = 'декабрь 2026';

type Rule = [RegExp, (m: RegExpMatchArray) => number | null];

const num = (s: string): number => Number(s.replace(',', '.'));

const step = (x: number, table: [number, number][]): number | null => {
  for (const [lim, v] of table) if (x <= lim) return v;
  return null;
};

const POLES: Record<string, number> = { '1P': 1, '1P+N': 1.6, '2P': 2.3, '3P': 3.4, '3P+N': 4.2, '4P': 4.6 };

const CABLE_3: [number, number][] = [[1.5, 3.9], [2.5, 5.4], [4, 8.5], [6, 12.5], [10, 21], [16, 33], [25, 52], [35, 72], [50, 98]];
const CABLE_5: [number, number][] = [[1.5, 6.2], [2.5, 8.8], [4, 13.5], [6, 20], [10, 34], [16, 54], [25, 85], [35, 118], [50, 160]];
const CABLE_2: [number, number][] = [[1.5, 2.8], [2.5, 3.9], [4, 6], [6, 8.8], [10, 15]];
const MARK: Record<string, number> = { 'ВВГнг(А)-LS': 1, 'ВВГнг(А)-FRLS': 1.25, NYM: 1.15 };

const ICU_K = (s: string | undefined): number => (s === '6' ? 1.6 : (s === '10' ? 3 : 1));

const mcb = (poles: string, curve: string, In: number, icu?: string): number | null => {
  const base = In <= 25 ? 6.7 : (In <= 40 ? 8 : (In <= 63 ? 11 : (In <= 80 ? 32 : (In <= 100 ? 37 : (In <= 125 ? 45 : null)))));
  const k = POLES[poles];
  if (base === null || !k) return null;
  return base * k * (curve === 'D' ? 1.3 : 1) * ICU_K(icu);
};

const rcd = (poles: string, In: number, ma: number, type: string | undefined, sel: boolean): number | null => {
  const base = step(In, [[25, 35], [32, 40], [40, 46], [63, 60], [80, 95], [100, 120]]);
  if (base === null) return null;
  const tk = type === 'A' ? 1.6 : (type === 'F' ? 2.6 : (type === 'B' ? 9 : 1));
  return base * (poles === '4P' ? 1.9 : 1) * tk * (ma <= 10 ? 1.3 : 1) * (sel ? 2.5 : 1);
};

const RULES: Rule[] = [
  [/^Щиток на (\d+) модул/, m => step(Number(m[1]), [[12, 45], [18, 55], [24, 75], [36, 95], [48, 140], [54, 170], [72, 230], [96, 320], [144, 480]])],
  [/^(?:Вводной автомат|Автомат) (1P\+N|1P|2P|3P\+N|3P|4P) ([BCD])(\d+)(?:, (\d+(?:,\d)?) кА)?$/, m => mcb(m[1], m[2], Number(m[3]), m[4])],
  [/^Дифавтомат (1P\+N|2P|3P\+N|4P) ([BCD])(\d+) (\d+) мА(?: тип (AC|A|F|B))?(?:, (\d+(?:,\d)?) кА)?$/, m => {
    const base = step(Number(m[3]), [[25, 45], [32, 50], [40, 55], [63, 75]]);
    if (base === null) return null;
    const tk = m[5] === 'A' ? 1.4 : (m[5] === 'F' ? 2.2 : (m[5] === 'B' ? 7 : 1));
    return base * (m[1] === '4P' || m[1] === '3P+N' ? 4.5 : 1) * tk * (Number(m[4]) <= 10 ? 1.2 : 1) * ICU_K(m[6]);
  }],
  [/^УЗО (2P|4P) (\d+) А (\d+) мА(?: тип (AC|A|F|B)(, S)?)?$/, m => rcd(m[1], Number(m[2]), Number(m[3]), m[4], !!m[5])],
  [/^Реле контроля напряжения (\d+) А$/, m => step(Number(m[1]), [[40, 85], [50, 95], [63, 110]])],
  [/^Реле контроля напряжения с управлением контактором$/, () => 75],
  [/^Контактор модульный (2P|4P) (\d+) А$/, m => {
    const base = step(Number(m[2]), [[25, 45], [40, 70], [63, 110], [100, 200], [125, 240]]);
    return base === null ? null : base * (m[1] === '4P' ? 1.45 : 1);
  }],
  [/^УЗИП тип 2 1P\+N/, () => 60],
  [/^УЗИП тип 2 3P\+N/, () => 120],
  [/^УЗИП тип 1\+2 1P\+N/, () => 180],
  [/^УЗИП тип 1\+2 3P\+N/, () => 320],
  [/^УЗДП/, () => 230],
  [/^Реле приоритета нагрузки$/, () => 150],
  [/^(ВВГнг\(А\)-LS|ВВГнг\(А\)-FRLS|NYM) ([235])×(\d+(?:,\d)?)$/, m => {
    const t = m[2] === '3' ? CABLE_3 : (m[2] === '5' ? CABLE_5 : CABLE_2);
    const v = step(num(m[3]), t);
    return v === null ? null : v * MARK[m[1]];
  }],
  [/^Шина N/, () => 20],
  [/^Шина PE/, () => 20],
  [/^Шина соединительная \(гребёнка\) (1P|2P|3P|4P)( 100 А)?$/, m => ({ '1P': 12, '2P': 20, '3P': 25, '4P': 30 } as Record<string, number>)[m[1]] * (m[2] ? 1.6 : 1)],
  [/^Провод ПуГВ \(ПВ3\) (\d+(?:,\d)?) мм²/, m => step(num(m[1]), [[1.5, 0.9], [2.5, 1.4], [4, 2.2], [6, 3.2], [10, 5.2], [16, 8.2], [25, 13], [35, 18]])],
  [/^Наконечник НШВИ (\d+(?:,\d)?) мм²$/, m => step(num(m[1]), [[1.5, 0.1], [2.5, 0.12], [4, 0.15], [6, 0.2], [10, 0.3], [16, 0.45], [25, 0.7], [35, 0.9]])],
  [/^Труба гофрированная ПВХ (\d+) мм$/, m => step(Number(m[1]), [[16, 0.45], [20, 0.6], [25, 0.85], [32, 1.3], [40, 1.9]])],
  [/^Короб пластиковый (\d+)×\d+ мм$/, m => step(Number(m[1]), [[16, 1.9], [25, 2.2], [40, 4.2]])],
  [/^Коробка распределительная/, () => 2.5],
  [/^СИП-4 4×(\d+) мм²$/, m => step(Number(m[1]), [[16, 7.5], [25, 11], [35, 15], [50, 21]])],
  [/^СИП-4 2×(\d+) мм²$/, m => step(Number(m[1]), [[16, 4], [25, 6], [35, 8], [50, 11]])],
  [/^Зажим анкерный для СИП$/, () => 12],
  [/^Зажим прокалывающий для СИП$/, () => 8],
  [/^Перемычка разделения PEN/, () => 5],
  [/^Главная заземляющая шина/, () => 60],
  [/^Электрод заземления, уголок/, () => 45],
  [/^Полоса стальная оцинкованная 40×4$/, () => 7],
  [/^Кабель UTP cat\.5e/, () => 1.2],
  [/^Кабель коаксиальный RG-6/, () => 1.5],
  [/^Кабель КСПВ/, () => 0.8],
  [/^Коннектор RJ45/, () => 0.5],
  [/^Розетка компьютерная RJ45/, () => 15],
  [/^Розетка TV/, () => 10],
  [/^Розетка 230 В двойная/, () => 15],
  [/^Коммутатор (\d+) порт(?:а|ов)?$/, m => step(Number(m[1]), [[5, 35], [8, 50], [16, 150], [24, 300], [48, 1300]])],
  [/^Коммутатор (\d+) порт(?:а|ов)? PoE$/, m => step(Number(m[1]), [[5, 95], [8, 180], [16, 600], [24, 700], [48, 2900]])],
  [/^Делитель TV на (\d+) /, m => step(Number(m[1]), [[2, 20], [3, 22], [4, 25], [6, 32], [8, 40]])],
  [/^Щиток слаботочный/, () => 150],
  [/^Нагревательный мат \d+ Вт\/м² (\d+(?:,\d+)?) м²$/, m => 65 * num(m[1])],
  [/^Нагревательный кабель \d+ Вт\/м (\d[\d\s]*) Вт/, m => 0.13 * Number(m[1].replace(/\s/g, ''))],
  [/^Инфракрасная плёнка/, () => 25],
  [/^Терморегулятор/, () => 120],
  [/^Гофротрубка 16 мм для датчика пола$/, () => 1]
];

export function refPrice(name: string): number | null {
  const n = name.trim();
  for (const [re, f] of RULES) {
    const m = n.match(re);
    if (m) {
      const v = f(m);
      return v === null || !isFinite(v) || v <= 0 ? null : round2(v);
    }
  }
  return null;
}

export const REF_LABOR: Record<WorkKey, number> = {
  demolish: 6,
  box: 12,
  visit: 35,
  panel: 150,
  module: 12,
  chase: 10,
  cable: 3,
  socket: 25,
  switch: 15,
  light: 30,
  power: 40,
  floor: 25,
  weak: 20,
  weakCable: 2.5
};

export const marketRegion = (m: Market | undefined, address: string): Region => m?.region ?? guessRegion(address) ?? 'minsk';

const half = (x: number): number => Math.round(x * 2) / 2;

export function refLabor(region: Region): Record<WorkKey, number> {
  const k = regionOf(region).k;
  const out = {} as Record<WorkKey, number>;
  (Object.keys(REF_LABOR) as WorkKey[]).forEach(key => { out[key] = half(REF_LABOR[key] * k); });
  return out;
}

export interface PriceBook {
  prices: Record<string, number>;
  labor: WorkPrices;
  refPrices: Record<string, number>;
  refLabor: Partial<Record<WorkKey, number>>;
  on: boolean;
  region: Region;
}

export function priceBook(names: Iterable<string>, prices: Record<string, number>, labor: WorkPrices, market: Market | undefined, address: string): PriceBook {
  const region = marketRegion(market, address);
  const refPrices: Record<string, number> = {};
  for (const n of names) {
    if (prices[n] !== undefined || refPrices[n] !== undefined) continue;
    const v = refPrice(n);
    if (v !== null) refPrices[n] = v;
  }
  const lab = refLabor(region);
  const refL: Partial<Record<WorkKey, number>> = {};
  (Object.keys(lab) as WorkKey[]).forEach(k => { if (labor[k] === undefined) refL[k] = lab[k]; });
  const on = !!market?.ref;
  return {
    prices: on ? { ...refPrices, ...prices } : prices,
    labor: on ? { ...refL, ...labor } : labor,
    refPrices,
    refLabor: refL,
    on,
    region
  };
}
