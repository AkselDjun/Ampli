import type { BoxType, LineType } from './types';

export const STD = [6, 10, 16, 20, 25, 32, 40, 50, 63];
export const STD_IN = [16, 20, 25, 32, 40, 50, 63, 80, 100];
export const SECTIONS = [1.5, 2.5, 4, 6, 10, 16, 25, 35];

export const IZ: Record<'wall' | 'open', Record<1 | 3, number[]>> = {
  wall: { 1: [19, 27, 38, 46, 70, 85, 115, 135], 3: [17, 25, 35, 42, 55, 75, 95, 120] },
  open: { 1: [19, 27, 38, 50, 70, 90, 115, 140], 3: [19, 25, 35, 42, 55, 75, 95, 120] }
};

export const RHO = 0.0225;
export const RHO_20 = 0.0175;
export const RHO_HOT_K = 1.5;
export const ALL_STEPS = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125];
export const TRIP_MULT: Record<string, number> = { B: 5, C: 10, D: 20 };
export const TRIP_LO: Record<string, number> = { B: 3, C: 5, D: 10 };
export const PE_MAX_S = 16;
export const KZ_TIME = 0.4;
export const SINGLE_INPUT_KW = 12;
export const INS_MIN_MOHM = 0.5;
export const LEAK_FRACTION = 1 / 3;
export const rcdTripMs = (ma: number): number => (ma > 30 ? 500 : 300);
export const RCD_STD_REF = 'ГОСТ IEC 61008-1 и ГОСТ IEC 61009-1, табл. 1';
export const LEAK_PER_M_MA = 0.01;
export const LEAK_PER_A_MA = 0.4;
export const SIZES = [12, 18, 24, 36, 48, 72];
const HEAT_RX = /водонагрев|бойлер|кот[её]л(?!ьн)|т[её]плый пол|конвектор|электроотоп|полотенцесуш|проточн/i;
const FUEL_RX = /газов|твердотоплив|твёрдотоплив|пеллет|дизель/i;
export const isHeat = (name: string): boolean => HEAT_RX.test(name) && !FUEL_RX.test(name);
export const HEAT_PLUG_KW = 5;
export const EV_RX = /электромобил|зарядн\S* станц|станц\S* зарядн|wallbox/i;
const TYPE_A_RX = /стиральн|сушильн|посудомо|индукц|(?<![а-яё])варочн|электроплит|кондицион|тепловой насос/i;
export const isTypeA = (name: string): boolean => TYPE_A_RX.test(name) || EV_RX.test(name) || isStove(name);
export const VR_STD = [40, 50, 63];
export const SN_CH2_DATE = '07.12.2026';
export const SN_CH2_AT = Date.UTC(2026, 11, 6, 21, 0);
export const OUT10_AT = Date.UTC(2026, 11, 25, 21, 0);
export const RCD_STD = [16, 25, 32, 40, 63, 80, 100];
export const RCD10_MAX_IN = 40;
export const MOTOR_RX = /кондицион|тепловой насос|насос|компрессор/i;
export const MOTOR_COS = 0.8;
export const INRUSH_RX = /(?<!теплов\S*\s)насос|компрессор|станок|сварочн|привод ворот/i;
export const isInrush = (name: string): boolean => INRUSH_RX.test(name);
export const LONG_RX = /стиральн|сушильн|посудомо|водонагрев|бойлер/i;
export const LONG_MIN_IN = 16;
export const STOVE_MIN_IN = 32;
export const isStove = (name: string): boolean => /электроплит|(?<![а-яё])варочн|(?<![а-яё])плита(?![а-яё])/i.test(name) && !/газов/i.test(name);
const WATER_RX = /водонагрев|бойлер|проточн/i;
export const needsRcd = (name: string): boolean => isStove(name) || (WATER_RX.test(name) && !FUEL_RX.test(name));
export const LOAD_WARN = 0.9;
export const MARGIN_MAX = 1.5;
export const BOX_NAME: Record<'brick' | 'gkl' | 'surface', string> = { brick: 'для бетона и кирпича', gkl: 'для гипсокартона', surface: 'накладная IP54' };
export const IN_CABLE: Record<'vvg' | 'frls' | 'nym', string> = { vvg: 'ВВГнг(А)-LS', frls: 'ВВГнг(А)-FRLS', nym: 'NYM' };
export const ROWLEN: Record<number, number> = { 12: 12, 18: 18, 24: 12, 36: 18, 48: 12, 72: 18 };

export interface TypeDef {
  label: string;
  short: string;
  minS: number;
  minIn: number;
  curve: string;
  rcd: boolean;
  tag: string;
}

export const TYPES: Record<LineType, TypeDef> = {
  light: { label: 'Освещение', short: 'Свет', minS: 1.5, minIn: 10, curve: 'B', rcd: true, tag: 'l' },
  socket: { label: 'Розетки', short: 'Розетки', minS: 2.5, minIn: 16, curve: 'C', rcd: true, tag: 's' },
  power: { label: 'Силовая', short: 'Силовая', minS: 2.5, minIn: 10, curve: 'C', rcd: true, tag: 'p' }
};

export const TYPE_KEYS = Object.keys(TYPES) as LineType[];

export const PRESETS: [string, number, string][] = [
  ['Чайник', 2200, 's'], ['Микроволновая печь', 1200, 's'], ['Холодильник', 150, 's'], ['Вытяжка', 200, 's'],
  ['Посудомоечная машина', 2000, 'sp'], ['Стиральная машина', 2200, 'sp'], ['Духовой шкаф', 2500, 'p'],
  ['Варочная панель', 4500, 'p'], ['Электроплита', 7000, 'p'], ['Водонагреватель', 2000, 'p'],
  ['Кондиционер', 1200, 'p'], ['Телевизор', 150, 's'], ['Компьютер', 400, 's'], ['Пылесос', 1600, 's'],
  ['Фен', 1800, 's'], ['Утюг', 2200, 's'], ['Обогреватель', 1500, 'sp'], ['Тёплый пол', 800, 'p'],
  ['Светильник', 60, 'l'], ['Люстра', 180, 'l'], ['LED-лента', 14, 'l'], ['Зарядка электромобиля', 7400, 'p'],
  ['Электрокотёл', 9000, 'p'], ['Скважинный насос', 1100, 'p'], ['Насосная станция', 900, 'sp'], ['Циркуляционный насос', 100, 'sp'],
  ['Дренажный насос', 400, 'sp'], ['Тепловой насос', 3000, 'p'], ['Электрокаменка', 9000, 'p'], ['Привод ворот', 300, 'sp'],
  ['Компрессор', 1500, 'sp'], ['Сварочный аппарат', 5000, 'p'], ['Станок', 1500, 'sp']
];

export const STATUS = { ok: 'Норма', warn: 'Совет', bad: 'Нарушение' } as const;

export const KO_LEGACY = 0.75;
export const KO_FLAT = 0.4;
export const KO_HOUSE = 0.5;
export const koDefault = (house: boolean): number => (house ? KO_HOUSE : KO_FLAT);

export const CLIMITS: Record<string, [number, number]> = { ko: [0.3, 1], k: [0.5, 1], alloc: [1, 500], zs: [0.05, 2], feeder: [0, 3], margin: [1, 1.5], sip: [0, 500], rz: [0, 500] };

export const isBox = (b: unknown): b is BoxType => b === 'brick' || b === 'gkl' || b === 'surface';
