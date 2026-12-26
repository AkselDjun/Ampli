import type { Cfg, Line, LineResult, LineType, Project } from './types';
import { calcLine, cfgN, loopOhm } from './calc';
import { defaultCfg, mkLine } from './templates';
import { KO_FLAT, LEAK_FRACTION, LEAK_PER_A_MA, LEAK_PER_M_MA, RHO, SECTIONS, STD, TRIP_MULT, TYPES } from './norms';
import { newProject } from './project';

export type CalcId = 'cable' | 'drop' | 'loop' | 'power' | 'leak' | 'wire';

export interface CalcPage {
  id: CalcId;
  title: string;
  lead: string;
  norm: string;
}

export const CALC_PAGES: CalcPage[] = [
  { id: 'cable', title: 'Сечение кабеля и автомат по мощности', lead: 'Ток группы, номинал автомата, сечение медного кабеля и потеря напряжения для квартиры или дома.', norm: 'ТКП 339-2022, табл. 1.3.4 и 1.3.6 ПУЭ; СН 4.04.01-2019, п. 9.14' },
  { id: 'drop', title: 'Потеря напряжения в кабеле', lead: 'Сколько процентов напряжения теряется на линии заданной длины и сечения и укладывается ли это в норму.', norm: 'СН 4.04.01-2019, п. 9.14: 3 % для освещения, 5 % для остальных' },
  { id: 'loop', title: 'Петля фаза-нуль и ток короткого замыкания', lead: 'Ток однофазного замыкания в конце линии и отключит ли его автомат за 0,4 с.', norm: 'ТКП 339-2022, п. 4.3.5.4, п. 4.4.28.5' },
  { id: 'power', title: 'Ток по мощности и мощность по току', lead: 'Перевод киловатт в амперы и обратно для одной и трёх фаз с учётом cos φ.', norm: 'I = P / (U · cos φ); для трёх фаз I = P / (√3 · 400 · cos φ)' },
  { id: 'leak', title: 'Ток утечки на УЗО', lead: 'Оценка фонового тока утечки линии и проверка, что он не больше трети уставки УЗО.', norm: 'СН 4.04.01-2019, п. 16.3.7' },
  { id: 'wire', title: 'Сечение кабеля по диаметру жилы', lead: 'Настоящее сечение жилы по замеру штангенциркулем и проверка сопротивления жилы, если кабель кажется тоньше заявленного.', norm: 'ГОСТ 22483-2012, табл. 1 и 2: наибольшее сопротивление медной жилы при 20 °C' }
];

export const VOLT_1 = 230;
export const VOLT_3 = 400;

export const CALC_MAX = { kw: 200, len: 500, dropKw: 1000, dropLen: 2000, zs: 5, loopLen: 1000, amps: 5000, leakLen: 2000, leakAmps: 1000, d: 20, n: 500 };

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));

export interface CableIn {
  kw: number;
  len: number;
  kind: LineType;
  three: boolean;
  method: 'wall' | 'open';
  cos: number;
}

function cableLine(x: CableIn): { line: Line; cfg: Cfg } {
  const kind = x.three ? 'power' : x.kind;
  const w = Math.round(clamp(x.kw, 0, CALC_MAX.kw) * 1000);
  const line = mkLine(TYPES[kind].label, kind, clamp(x.len, 0, CALC_MAX.len), [['Нагрузка', w, 1]], x.three ? '3' : 'L1');
  line.apps = line.apps.map(a => ({ ...a, cos: clamp(x.cos, 0.3, 1) }));
  const cfg: Cfg = { ...defaultCfg(), ko: KO_FLAT, supply: x.three ? 3 : 1, method: x.method, prot: 'rcbo' };
  return { line, cfg };
}

export function cableCalc(x: CableIn): LineResult {
  const { line, cfg } = cableLine(x);
  return calcLine(line, { ...cfgN(cfg), light: x.kind === 'light' });
}

export function cableProject(x: CableIn): Project {
  const { line, cfg } = cableLine(x);
  return newProject({ sample: false, cfg, lines: [line] }, 'Расчёт: ' + TYPES[line.type].label.toLowerCase());
}

export function currentOf(kw: number, three: boolean, cos: number): number {
  const w = clamp(kw, 0, CALC_MAX.dropKw) * 1000;
  const c = clamp(cos, 0.3, 1);
  return three ? w / (Math.sqrt(3) * VOLT_3 * c) : w / (VOLT_1 * c);
}

export function powerOf(amps: number, three: boolean, cos: number): number {
  const i = clamp(amps, 0, CALC_MAX.amps);
  const c = clamp(cos, 0.3, 1);
  return (three ? Math.sqrt(3) * VOLT_3 * i * c : VOLT_1 * i * c) / 1000;
}

export interface DropIn {
  kw: number;
  len: number;
  S: number;
  three: boolean;
  cos: number;
  light: boolean;
}

export interface DropOut {
  I: number;
  du: number;
  volts: number;
  limit: number;
  ok: boolean;
  minS: number | null;
}

export function dropCalc(x: DropIn): DropOut {
  const I = currentOf(x.kw, x.three, x.cos);
  const len = clamp(x.len, 0, CALC_MAX.dropLen);
  const at = (S: number): number => (x.three ? Math.sqrt(3) * RHO * len * I / (S * VOLT_3) : 2 * RHO * len * I / (S * VOLT_1)) * 100;
  const S = SECTIONS.includes(x.S) ? x.S : SECTIONS[0];
  const du = at(S);
  const limit = (x.light ? 3 : 5) + Math.min(0.5, Math.max(0, len - 100) * 0.005);
  return { I, du, volts: du / 100 * (x.three ? VOLT_3 : VOLT_1), limit, ok: du <= limit, minS: SECTIONS.find(s => at(s) <= limit) ?? null };
}

export interface LoopIn {
  zs: number;
  len: number;
  S: number;
  In: number;
  curve: 'B' | 'C' | 'D';
}

export interface LoopOut {
  z: number;
  ik: number;
  need: number;
  ok: boolean;
  maxLen: number | null;
}

export function loopCalc(x: LoopIn): LoopOut {
  const zs = clamp(x.zs, 0.01, CALC_MAX.zs);
  const S = SECTIONS.includes(x.S) ? x.S : SECTIONS[0];
  const len = clamp(x.len, 0, CALC_MAX.loopLen);
  const In = STD.includes(x.In) ? x.In : 16;
  const z = zs + loopOhm(S, len);
  const ik = VOLT_1 / z;
  const need = (TRIP_MULT[x.curve] ?? 10) * In;
  const per = loopOhm(S, 1);
  const room = VOLT_1 / need - zs;
  return { z, ik, need, ok: ik >= need, maxLen: room > 0 ? Math.floor(room / per) : null };
}

export interface LeakIn {
  len: number;
  amps: number;
  ma: 10 | 30;
}

export interface LeakOut {
  est: number;
  limit: number;
  ok: boolean;
}

export function leakCalc(x: LeakIn): LeakOut {
  const est = clamp(x.len, 0, CALC_MAX.leakLen) * LEAK_PER_M_MA + clamp(x.amps, 0, CALC_MAX.leakAmps) * LEAK_PER_A_MA;
  const limit = x.ma * LEAK_FRACTION;
  return { est, limit, ok: est <= limit };
}

export const isCalcId = (v: unknown): v is CalcId => CALC_PAGES.some(p => p.id === v);

export const WIRE_RMAX: Record<number, number> = { 1.5: 12.1, 2.5: 7.41, 4: 4.61, 6: 3.08, 10: 1.83, 16: 1.15, 25: 0.727, 35: 0.524 };
export const WIRE_SECTIONS = Object.keys(WIRE_RMAX).map(Number).sort((p, q) => p - q);
export const WIRE_OK = 3;
export const WIRE_TOL = 8;

export interface WireIn {
  d: number;
  n: number;
  nom: number;
  len?: number;
  ohm?: number;
}

export interface WireOut {
  S: number;
  dNom: number;
  short: number;
  level: 'ok' | 'tol' | 'low';
  rMax: number;
  rKm: number | null;
  rOk: boolean | null;
}

export function wireCalc(x: WireIn): WireOut {
  const d = clamp(x.d, 0, CALC_MAX.d);
  const n = Math.round(clamp(x.n, 1, CALC_MAX.n));
  const nom = WIRE_RMAX[x.nom] ? x.nom : 2.5;
  const S = n * Math.PI * d * d / 4;
  const short = (1 - S / nom) * 100;
  const level = short <= WIRE_OK ? 'ok' : short <= WIRE_TOL ? 'tol' : 'low';
  const rMax = WIRE_RMAX[nom];
  const len = x.len !== undefined && Number.isFinite(x.len) ? x.len : 0;
  const ohm = x.ohm !== undefined && Number.isFinite(x.ohm) ? x.ohm : 0;
  const rKm = len > 0 && ohm > 0 ? ohm / len * 1000 : null;
  return { S, dNom: Math.sqrt(4 * nom / (n * Math.PI)), short, level, rMax, rKm, rOk: rKm === null ? null : rKm <= rMax };
}
