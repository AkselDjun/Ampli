import type { Appliance, Cfg, CfgN, Line, LineResult } from './types';
import { ALL_STEPS, INS_MIN_MOHM, LONG_MIN_IN, LONG_RX, PE_MAX_S, RHO, RHO_20, RHO_HOT_K, SIZES, STD, TRIP_MULT, isHeat, isStove, needsRcd } from './norms';
import { calcLine, cfgN, demand } from './calc';
import { GEN_SOCKETS, GEN_SOCKET_W } from './gensock';
import { apart, fmt, fs, plural } from './format';
import type { Metal, Part, PartApp, PartDev, PartLine } from './partdata';
import { PART_SECS } from './partdata';

export type RowK = 'ok' | 'bad' | 'check' | 'adv' | 'skip';

export interface PartRow {
  id: string;
  k: RowK;
  title: string;
  text: string;
  ref: string;
  maybe?: true;
  practice?: true;
  need?: string;
}

export type PartState = 'ok' | 'bad' | 'check';

export interface LineCheck {
  rows: PartRow[];
  state: PartState;
  maybe: boolean;
  touched: boolean;
  r?: LineResult;
}

export interface Breaker {
  dev?: PartDev;
  In?: number;
  curve?: string;
  kind: 'mcb' | 'rcbo';
  mod: number;
  change: 'keep' | 'swap' | 'new' | 'off' | 'none';
}

const AMP: Record<Metal, Record<1 | 3, Partial<Record<number, number>>>> = {
  cu: { 1: { 1: 15, 1.5: 18, 2.5: 25, 4: 32, 6: 40, 10: 55, 16: 80 }, 3: { 1: 14, 1.5: 15, 2.5: 21, 4: 27, 6: 34, 10: 50, 16: 70 } },
  al: { 1: { 2: 17, 2.5: 19, 4: 25, 6: 31, 10: 42, 16: 60 }, 3: { 2: 14, 2.5: 16, 4: 21, 6: 26 } }
};
const RHO_K: Record<Metal, number> = { cu: 1, al: 0.028 / 0.0175 };
const METAL_NAME: Record<Metal, string> = { cu: 'медь', al: 'алюминий' };
const SOCKET_IN = 16;
const LIGHT_IN = 10;
const NET_ZS = 0.5;
const SPARE = 1.2;

const REF_PE = 'СН 4.04.01-2019, п. 16.3.3, п. 16.3.11';
const REF_INS = 'ТКП 339-2022, п. 4.4.26.1, табл. 4.4.46';
const REF_DROP = 'СН 4.04.01-2019, п. 9.14';
const REF_KZ = 'ТКП 339-2022, п. 4.4.28.5';

export const ampRef = (metal: Metal | undefined, sec?: number): string => 'ПУЭ, табл. ' + (metal === 'al' ? (sec && sec >= 10 ? '1.3.7' : '1.3.5') : metal === 'cu' ? '1.3.4' : '1.3.4 и 1.3.5');
export const ampOf = (metal: Metal, sec: number, three = false): number | undefined => AMP[metal][three ? 3 : 1][sec];

const amps = (v: number): string => fmt(v, 1).replace(/,0$/, '') + ' А';
const trim0 = (s: string): string => s.replace(/(,\d*?)0+$/, '$1').replace(/,$/, '');
const kw = (w: number): string => fmt(w / 1000, 1).replace(/,0$/, '') + ' кВт';
export const live = (d: PartDev): boolean => d.act !== 'off';
export const known = (d: PartDev | undefined): number | undefined => (d && d.sure !== 'no' ? d.In : undefined);

const toApps = (apps: PartApp[]): Appliance[] => apps.map((a, i) => ({ id: String(i), name: a.name, w: a.w, n: a.n }));
export const devOf = (p: Part, l: PartLine): PartDev | undefined => p.devs.find(d => d.line === l.id);
export const pointsOf = (p: Part, l: PartLine) => p.points.filter(q => q.line === l.id);
export const lenOf = (l: PartLine): number | undefined => l.len ?? (l.act === 'swap' && l.sure !== 'no' ? l.cable.len : undefined);
export const lineName = (l: PartLine): string => l.name.trim() || 'Без названия';

export const isTouched = (p: Part, l: PartLine): boolean => {
  if (l.act !== 'keep') return true;
  const d = devOf(p, l);
  return l.apps.some(a => !a.was) || (!!d && d.act !== 'keep') || pointsOf(p, l).some(q => q.act !== 'keep');
};

export type HasRcd = 'yes' | 'no' | 'unknown';

const groupRcd = (p: Part, l: PartLine): HasRcd => {
  const rcds = p.devs.filter(d => d.kind === 'rcd' && live(d));
  const own = rcds.find(d => d.lines?.includes(l.id));
  if (own) return own.ma === undefined ? 'unknown' : own.ma <= 30 ? 'yes' : 'no';
  return rcds.some(d => !d.lines?.length) ? 'unknown' : p.devs.length ? 'no' : 'unknown';
};

export function hasRcd(p: Part, l: PartLine): HasRcd {
  const b = breakerOf(p, l);
  if (b.kind === 'rcbo') return b.change !== 'keep' ? 'yes' : b.dev?.ma === undefined ? 'unknown' : b.dev.ma <= 30 ? 'yes' : 'no';
  return groupRcd(p, l);
}

export function partCfg(p: Part): Cfg {
  const { net } = p;
  return { supply: net.supply, method: net.method, drop: 0, ko: net.ko, k: 1, alloc: net.alloc ?? 100, minS: 'safe', zs: net.zs ?? NET_ZS, feeder: 0, prot: 'rcbo', walls: net.walls };
}

const cfgOf = (p: Part, at?: number): CfgN => cfgN(partCfg(p), at);

export function asLine(p: Part, l: PartLine): Line {
  const n = pointsOf(p, l).filter(q => q.k === 's' && q.act !== 'off').reduce((s, q) => s + q.n, 0);
  const d = devOf(p, l);
  return {
    id: l.id, name: l.name, type: l.type, phase: l.three && l.type === 'power' && p.net.supply === 3 ? '3' : 'L1', len: lenOf(l) ?? 0, apps: toApps(l.apps), zone: l.zone,
    prot: groupRcd(p, l) === 'yes' ? 'rcd' : 'rcbo',
    ...(l.wet ? { wet: true } : {}),
    ...(l.type === 'socket' ? { sockets: n || GEN_SOCKETS, ...(l.apps.length ? {} : { perSocket: GEN_SOCKET_W }) } : {}),
    ...(d?.to?.In && (STD as number[]).includes(d.to.In) ? { dev: { In: d.to.In } } : {})
  };
}

export const newResult = (p: Part, l: PartLine, at?: number): LineResult => calcLine(asLine(p, l), cfgOf(p, at));

const cableRange = (l: PartLine): [number, number] => {
  const c = l.sure === 'no' ? {} : l.cable;
  const metals: Metal[] = c.metal ? [c.metal] : ['cu', 'al'];
  const amp = (m: Metal, s: number): number | undefined => ampOf(m, s, !!l.three);
  const all = metals.flatMap(m => (c.sec ? [c.sec] : [...PART_SECS[m]]).map(s => ({ m, s, a: amp(m, s) })));
  const sure = all.flatMap(x => x.a ?? []);
  if (!sure.length) return [0, Infinity];
  const least = all.flatMap(x => x.a ?? PART_SECS[x.m].filter(s => s < x.s).flatMap(s => amp(x.m, s) ?? []).slice(-1));
  return [Math.min(...least), c.metal && sure.length < all.length ? Infinity : Math.max(...sure)];
};

const capOf = (l: PartLine): number => (l.type === 'light' ? LIGHT_IN : l.type === 'socket' ? SOCKET_IN : STD[STD.length - 1]);
export const fitIn = (l: PartLine): number | undefined => STD.filter(i => i <= Math.min(cableRange(l)[0], capOf(l))).pop();
const wantsRcd = (l: PartLine): boolean => l.type !== 'power' || !!l.wet || l.apps.some(a => needsRcd(a.name));

export function breakerOf(p: Part, l: PartLine, at?: number): Breaker {
  const dev = devOf(p, l);
  if (l.act === 'off') return { dev, kind: dev?.kind === 'rcbo' ? 'rcbo' : 'mcb', mod: 0, change: dev ? 'off' : 'none' };
  if (l.act !== 'keep') {
    const r = newResult(p, l, at);
    const kind = r.rcbo ? 'rcbo' : 'mcb';
    const same = !!dev && dev.act === 'keep' && r.In !== null && known(dev) === r.In && dev.kind === kind;
    return { dev, In: r.In ?? undefined, curve: r.curve, kind, mod: same ? dev.mod : r.mod, change: same ? 'keep' : dev ? 'swap' : 'new' };
  }
  if (!dev) return { kind: 'mcb', mod: 0, change: 'none' };
  if (dev.act === 'off') return { dev, kind: 'mcb', mod: 0, change: 'off' };
  if (dev.act === 'keep') return { dev, In: known(dev), curve: dev.curve, kind: dev.kind === 'rcbo' ? 'rcbo' : 'mcb', mod: dev.mod, change: 'keep' };
  const bare = l.cable.pe !== 'yes' || l.sure === 'no';
  const kind = dev.to?.kind ?? (dev.kind === 'rcbo' || ((wantsRcd(l) || bare) && groupRcd(p, l) !== 'yes') ? 'rcbo' : 'mcb');
  return { dev, In: dev.to?.In ?? fitIn(l), curve: dev.to?.curve ?? (l.type === 'light' ? 'B' : 'C'), kind, mod: (l.three ? 3 : 1) + (kind === 'rcbo' ? 1 : 0), change: dev.act === 'new' ? 'new' : 'swap' };
}

const ampRow = (l: PartLine, b: Breaker): PartRow => {
  const c = l.sure === 'no' ? {} : l.cable;
  const [lo, hi] = cableRange(l);
  const ref = ampRef(c.metal, c.sec);
  const base = { id: 'amp', ref };
  if (b.In === undefined) return { ...base, k: 'check', title: 'Номинал автомата неизвестен', text: 'Без него не видно, защищён ли кабель от перегрузки.', need: 'номинал автомата' };
  const cable = [c.metal ? METAL_NAME[c.metal] : '', c.sec ? fs(c.sec) + ' мм²' : ''].filter(Boolean).join(' ');
  const maybe = l.sure === 'maybe' || b.dev?.sure === 'maybe' && b.change === 'keep' ? { maybe: true as const } : {};
  if (b.In <= lo) return { ...base, ...maybe, k: 'ok', title: 'Кабель защищён автоматом', text: 'Автомат ' + b.In + ' А, ' + (cable && lo === hi ? cable + ' держит до ' + lo + ' А.' : 'самый слабый возможный кабель держит ' + lo + ' А.') };
  if (hi === Infinity) return { ...base, k: 'check', title: 'Допустимый ток кабеля неизвестен', text: c.sec ? 'Автомат ' + b.In + ' А, а тока для такой жилы (' + cable + ') в таблице Ampli нет. Сверьте его по ПУЭ.' : 'Без сечения не видно, выдержит ли ' + cable + ' автомат ' + b.In + ' А.', need: c.sec ? 'допустимый ток кабеля' : 'сечение жилы' };
  if (b.In > hi) return { ...base, ...maybe, k: 'bad', title: 'Автомат слишком велик для кабеля', text: 'Автомат ' + b.In + ' А, а ' + (cable || 'кабель') + ' держит до ' + hi + ' А: при перегрузке кабель нагреется раньше, чем автомат отключится.' };
  if (c.sec && !c.metal && ampOf('al', c.sec, !!l.three) === undefined) return { ...base, k: 'check', title: 'Выдержит ли кабель автомат ' + b.In + ' А', text: 'Медь держит ' + hi + ' А, алюминий меньше, его тока в таблице Ampli нет.', need: 'материал жилы' };
  return { ...base, k: 'check', title: 'Выдержит ли кабель автомат ' + b.In + ' А', text: 'Зависит от жилы: от ' + lo + ' до ' + hi + ' А.', need: 'материал и сечение жилы' };
};

export interface Amps {
  add: number;
  lo: number;
  hi: number;
  unknown: boolean;
}

export const lineAmps = (p: Part, l: PartLine): Amps => {
  const three = !!l.three && p.net.supply === 3;
  const I = (apps: PartApp[]): number => {
    const va = demand(toApps(apps)).va;
    return three ? va / (Math.sqrt(3) * 400) : va / 230;
  };
  const added = l.apps.filter(a => !a.was);
  const old = l.apps.filter(a => a.was);
  const add = I(added);
  if (old.length) return { add, lo: I(l.apps), hi: I(l.apps), unknown: false };
  return { add, lo: add, hi: add + (known(devOf(p, l)) ?? Infinity), unknown: true };
};

const loadRow = (l: PartLine, b: Breaker, a: Amps): PartRow => {
  const base = { id: 'load', ref: 'ТКП 339-2022' };
  const need = 'приборы, которые уже включены в линию';
  if (b.In === undefined) return { ...base, k: a.add > 0 ? 'check' : 'skip', title: 'Нагрузка не сверена с автоматом', text: 'Номинал автомата неизвестен.', ...(a.add > 0 ? { need: 'номинал автомата' } : {}) };
  if (a.unknown && a.add === 0 && b.change === 'keep') return { ...base, k: 'ok', title: 'Нагрузка не меняется', text: 'Какие приборы включены, неизвестно, но больше ' + b.In + ' А автомат не пропустит.' };
  const maybe = l.sure === 'maybe' ? { maybe: true as const } : {};
  if (a.hi <= b.In) return { ...base, ...maybe, k: 'ok', title: 'Нагрузка помещается', text: 'Старые и новые приборы вместе ' + amps(a.hi) + ', автомат ' + b.In + ' А.' };
  if (a.lo > b.In) return { ...base, ...maybe, k: 'bad', title: 'Линия перегружена', text: (a.unknown ? 'Одни новые приборы ' : 'Старые и новые приборы вместе ') + amps(a.lo) + ', автомат ' + b.In + ' А. Нужна отдельная линия.' };
  return { ...base, k: 'check', title: 'Поместится ли нагрузка', text: a.add > 0 ? 'Новые приборы ' + amps(a.add) + ' из ' + b.In + ' А. Сколько уже занято, неизвестно.' : 'Автомат станет ' + b.In + ' А. Хватит ли его старым приборам, неизвестно.', need };
};

const peRow = (p: Part, l: PartLine, touched: boolean): PartRow => {
  const base = { id: 'pe', ref: REF_PE };
  const pe = l.sure === 'no' ? undefined : l.cable.pe;
  const maybe = l.sure === 'maybe' ? { maybe: true as const } : {};
  if (pe === 'jumper') return { ...base, ...maybe, k: 'bad', ref: 'ТКП 339-2022, п. 4.3.15.2; СН 4.04.01-2019, п. 16.3.11', title: 'Перемычка N и PE в розетке', text: 'При обрыве нуля на корпусе прибора появится напряжение, а УЗО работать не будет. Перемычку убрать.' };
  if (pe === 'yes') return { ...base, ...maybe, k: 'ok', ref: 'ТКП 339-2022, п. 4.3.15.5', title: 'Заземление есть', text: 'N и PE идут отдельными жилами.' };
  if (pe === undefined) return { ...base, k: touched ? 'check' : 'skip', title: 'Есть ли заземление', text: 'Без PE линии обязательно нужно УЗО 30 мА.', ...(touched ? { need: 'наличие PE' } : {}) };
  const rcd = hasRcd(p, l);
  if (rcd === 'yes') return { ...base, ...maybe, k: 'adv', title: 'Нет заземления, защищает УЗО', text: 'Линию можно оставить под УЗО 30 мА. При ремонте замените кабель на трёхжильный.' };
  if (rcd === 'unknown') return { ...base, k: touched ? 'check' : 'adv', title: 'Нет заземления', text: 'Нужно УЗО 30 мА. Стоит ли оно на этой линии, неизвестно.', ...(touched ? { need: 'какие линии стоят под УЗО' } : {}) };
  return { ...base, ...maybe, k: touched ? 'bad' : 'adv', title: 'Нет ни заземления, ни УЗО', text: 'Поставьте УЗО 30 мА, а при ремонте замените кабель на трёхжильный.' };
};

const rcdRow = (p: Part, l: PartLine, touched: boolean): PartRow | null => {
  if (!wantsRcd(l) || (l.sure !== 'no' && l.cable.pe === 'no')) return null;
  const base = { id: 'rcd', ref: l.type === 'power' ? 'СН 4.04.01-2019, п. 16.3.3' : 'ТКП 339-2022 с изм. № 1, п. 4.3.18.5' };
  const rcd = hasRcd(p, l);
  if (rcd === 'yes') return { ...base, k: 'ok', title: 'УЗО 30 мА есть', text: 'Линия отключится при утечке на корпус или человека.' };
  if (rcd === 'unknown') return { ...base, k: touched ? 'check' : 'skip', title: 'Есть ли УЗО на линии', text: 'Отметьте, какие линии стоят под УЗО, и его ток утечки.', ...(touched ? { need: 'какие линии стоят под УЗО' } : {}) };
  return { ...base, k: touched ? 'bad' : 'adv', title: 'На линии нет УЗО', text: 'Поставьте дифавтомат или УЗО 30 мА.' };
};

const insRow = (l: PartLine, touched: boolean): PartRow => {
  const { ins } = l.cable;
  const base = { id: 'ins', ref: REF_INS };
  if (ins === undefined) return { ...base, k: touched ? 'check' : 'skip', title: 'Изоляция не измерена', text: 'Измерьте мегаомметром на 1000 В при отключённых приборах.', ...(touched ? { need: 'сопротивление изоляции' } : {}) };
  return ins < INS_MIN_MOHM
    ? { ...base, k: 'bad', title: 'Изоляция ' + fmt(ins, 2) + ' МОм', text: 'Меньше 0,5 МОм. Найдите повреждение или замените линию.' }
    : { ...base, k: 'ok', title: 'Изоляция в норме', text: fmt(ins, 1) + ' МОм, нужно не меньше 0,5 МОм.' };
};

export const extraLen = (p: Part, l: PartLine): number => pointsOf(p, l).filter(q => q.act === 'move' || q.act === 'new').reduce((m, q) => Math.max(m, q.m ?? 0), 0);

const dropRow = (p: Part, l: PartLine, b: Breaker, a: Amps): PartRow => {
  const base = { id: 'drop', ref: REF_DROP };
  const c = l.sure === 'no' ? {} : l.cable;
  if (!c.metal || !c.sec || !c.len) return { ...base, k: 'check', title: 'Потеря напряжения не посчитана', text: 'Нужны жила и длина линии.', need: c.metal && c.sec ? 'длина старой линии' : 'материал и сечение жилы' };
  const lim = l.type === 'light' ? 3 : 5;
  const len = c.len + extraLen(p, l);
  const three = !!l.three && p.net.supply === 3;
  const at = (I: number): number => (three ? Math.sqrt(3) * RHO * RHO_K[c.metal as Metal] * len * I / ((c.sec as number) * 400) : 2 * RHO * RHO_K[c.metal as Metal] * len * I / ((c.sec as number) * 230)) * 100;
  const lo = at(a.lo);
  const hi = at(Math.min(a.hi, b.In ?? a.hi));
  const maybe = l.sure === 'maybe' ? { maybe: true as const } : {};
  if (lo > lim) return { ...base, ...maybe, k: 'bad', title: 'Большая потеря напряжения', text: fmt(lo, 1) + ' % на ' + fmt(len, 0) + ' м, допустимо ' + lim + ' %.' };
  if (hi <= lim) return { ...base, ...maybe, k: 'ok', title: 'Потеря напряжения в норме', text: fmt(hi, 1) + ' % на ' + fmt(len, 0) + ' м, допустимо ' + lim + ' %.' };
  return { ...base, k: 'check', title: 'Потеря напряжения может быть велика', text: 'До ' + (Number.isFinite(hi) ? fmt(hi, 1) + ' %' : 'неизвестного значения') + ' на ' + fmt(len, 0) + ' м, допустимо ' + lim + ' %.', need: 'приборы, которые уже включены в линию' };
};

const kzRow = (p: Part, l: PartLine, b: Breaker, touched: boolean): PartRow => {
  const base = { id: 'kz', ref: REF_KZ };
  const { zs } = l.cable;
  const curve = b.curve ?? 'C';
  if (b.In === undefined) return { ...base, k: 'skip', title: 'Отключение при замыкании не проверено', text: 'Номинал автомата неизвестен.' };
  const needA = TRIP_MULT[curve] * b.In;
  const soft = b.curve === undefined ? { maybe: true as const } : {};
  const need = 'замер петли фаза-нуль';
  if (zs !== undefined) {
    const ik = 230 / zs;
    if (ik >= needA) return { ...base, ...soft, k: 'ok', title: 'Автомат отключит замыкание', text: 'Ток по замеру петли ' + fmt(ik, 0) + ' А, нужно ' + fmt(needA, 0) + ' А.' };
    if (b.curve === undefined && ik >= TRIP_MULT.B * b.In) return { ...base, k: 'check', title: 'Отключит ли автомат замыкание', text: 'Ток ' + fmt(ik, 0) + ' А хватит кривой B, но не C.', need: 'кривую автомата' };
    return { ...base, ...soft, k: 'bad', title: 'Автомат может не отключить замыкание', text: 'Ток по замеру петли ' + fmt(ik, 0) + ' А, нужно ' + fmt(needA, 0) + ' А. Возьмите меньший номинал или кривую B.' };
  }
  const c = l.sure === 'no' ? {} : l.cable;
  if (c.metal && c.sec && c.len) {
    const ohm = RHO_20 * RHO_K[c.metal] * RHO_HOT_K * (c.len + extraLen(p, l)) * (1 / c.sec + 1 / Math.min(c.sec, PE_MAX_S));
    const ik = 230 / ((p.net.zs ?? NET_ZS) + ohm);
    if (ik >= needA) return { ...base, maybe: true, k: 'ok', title: 'Автомат отключит замыкание по расчёту', text: 'Расчётный ток ' + fmt(ik, 0) + ' А, нужно ' + fmt(needA, 0) + ' А. Подтвердите замером петли.' };
  }
  return { ...base, k: touched ? 'check' : 'skip', title: 'Петля не измерена', text: 'Для автомата ' + b.In + ' А нужен ток не меньше ' + fmt(needA, 0) + ' А.', ...(touched ? { need } : {}) };
};

const alRow = (l: PartLine, touched: boolean): PartRow | null => {
  if (l.sure === 'no' || l.cable.metal !== 'al') return null;
  const base = { id: 'al', ref: 'ГОСТ 30331.15-2001, табл. 52J' };
  if (l.cable.sec && l.cable.sec < 2.5) return { ...base, k: touched ? 'bad' : 'adv', title: 'Алюминий тоньше 2,5 мм²', text: 'Для стационарной проводки это меньше допустимого. Замените линию на медь.' };
  return { ...base, k: 'adv', title: 'Алюминиевая жила', text: 'С медью соединяйте только через переходную клемму с пастой.' };
};

const stateOf = (rows: PartRow[]): PartState => (rows.some(r => r.k === 'bad') ? 'bad' : rows.some(r => r.k === 'check') ? 'check' : 'ok');

const newRows = (l: PartLine, r: LineResult, first: Line): PartRow[] => {
  const rows: PartRow[] = [];
  if (r.empty) rows.push({ id: 'apps', k: 'check', title: 'Приборы не вписаны', text: 'Без нагрузки автомат и кабель не подобрать.', ref: '', need: 'приборы новой линии' });
  if (!lenOf(l)) rows.push({ id: 'len', k: 'check', title: 'Длина не вписана', text: 'Без неё не посчитать потерю напряжения и ток замыкания.', ref: '', need: 'длина новой линии' });
  if (!r.empty && r.In) rows.push({ id: 'pick', k: r.status === 'bad' ? 'bad' : 'ok', title: 'Автомат ' + r.curve + r.In + (r.S ? ', кабель ' + fs(r.S) + ' мм²' : ''), text: r.status === 'bad' ? r.notes.join(' ') : 'Подобраны под ' + amps(r.I) + '.', ref: 'ТКП 339-2022' });
  else if (!r.empty) rows.push({ id: 'pick', k: 'bad', title: 'Линию не подобрать', text: r.notes.join(' '), ref: 'ТКП 339-2022' });
  if (first.perSocket && !r.empty) rows.push({ id: 'gen', k: 'adv', practice: true, title: 'Нагрузка принята', text: String(first.sockets) + ' ' + plural(Number(first.sockets), ['розетка', 'розетки', 'розеток']) + ' по ' + GEN_SOCKET_W + ' Вт. Впишите приборы, чтобы посчитать точнее.', ref: '' });
  if (r.status !== 'bad' && lenOf(l)) r.notes.forEach((t, i) => rows.push({ id: 'note' + i, k: 'adv', title: 'Обратите внимание', text: t, ref: '' }));
  return rows;
};

export function checkLine(p: Part, l: PartLine, at?: number): LineCheck {
  const touched = isTouched(p, l);
  if (l.act === 'off') return { rows: [], state: 'ok', maybe: false, touched };
  if (l.act !== 'keep') {
    const r = newResult(p, l, at);
    const rows = newRows(l, r, asLine(p, l));
    return { rows, state: stateOf(rows), maybe: false, touched, r };
  }
  const b = breakerOf(p, l, at);
  const a = lineAmps(p, l);
  const rows: PartRow[] = [];
  if (l.cable.bad) rows.push({ id: 'state', k: 'bad', practice: true, title: 'Следы нагрева или повреждения', text: 'Повреждённый участок и соединения замените.', ref: '' });
  if (b.change === 'off') rows.push({ id: 'cut', k: 'bad', title: 'Линия осталась без автомата', text: 'Автомат снимают, а линия остаётся. Подключите её к другому автомату или снимите.', ref: 'ТКП 339-2022' });
  rows.push(ampRow(l, b), loadRow(l, b, a), peRow(p, l, touched));
  const rcd = rcdRow(p, l, touched);
  if (rcd) rows.push(rcd);
  rows.push(insRow(l, touched));
  if (touched) rows.push(dropRow(p, l, b, a));
  rows.push(kzRow(p, l, b, touched));
  const al = alRow(l, touched);
  if (al) rows.push(al);
  if (l.type === 'socket' && b.In !== undefined && b.In > SOCKET_IN) rows.push({ id: 'plug', k: 'adv', title: 'Автомат больше тока розетки', text: 'Обычная розетка рассчитана на 16 А, автомат на ' + b.In + ' А. Поставьте C16.', ref: 'ГОСТ 30331.5-95, п. 433.2' });
  const heat = l.apps.filter(x => !x.was && (isHeat(x.name) || isStove(x.name)));
  if (heat.length) rows.push({ id: 'own', k: 'bad', title: 'Нужна отдельная линия', text: heat.map(x => x.name).join(', ') + ': подключают своей линией от щитка.', ref: heat.some(x => isStove(x.name)) ? 'СН 4.04.01-2019, п. 11.19' : 'СН 4.04.01-2019, п. 14.4' });
  else if (l.apps.some(x => !x.was && LONG_RX.test(x.name)) && b.In !== undefined && b.In < LONG_MIN_IN) rows.push({ id: 'long', k: 'adv', practice: true, title: 'Автомат меньше ' + LONG_MIN_IN + ' А', text: 'Стиральной, сушильной и посудомоечной машине обычно нужен автомат 16 А.', ref: '' });
  return { rows, state: stateOf(rows), maybe: rows.some(r => r.maybe), touched };
}

export interface PanelAfter {
  was: number;
  used: number;
  box?: number;
  free?: number;
  swap: boolean;
}

export function panelAfter(p: Part): PanelAfter {
  const byLine = new Map(p.lines.map(l => [l.id, l]));
  const was = p.devs.filter(d => d.act !== 'new').reduce((s, d) => s + d.mod, 0);
  let used = 0;
  for (const d of p.devs) {
    if (d.line && byLine.has(d.line)) continue;
    if (live(d)) used += d.mod;
  }
  for (const l of p.lines) used += breakerOf(p, l).mod;
  const swap = !!p.panel.swap;
  const auto = Math.ceil(used * SPARE);
  const box = swap ? p.panel.to ?? SIZES.find(s => s >= auto) ?? Math.ceil(auto / SIZES[SIZES.length - 1]) * SIZES[SIZES.length - 1] : p.panel.sure === 'no' ? undefined : p.panel.box;
  return { was, used, swap, ...(box === undefined ? {} : { box, free: box - used }) };
}

export function checkPanel(p: Part): PartRow[] {
  const rows: PartRow[] = [];
  const a = panelAfter(p);
  const adds = a.used > a.was || p.devs.some(d => d.act === 'new' || d.act === 'swap') || p.lines.some(l => l.act === 'new' || l.act === 'swap');
  const maybe = !a.swap && p.panel.sure === 'maybe' ? { maybe: true as const } : {};
  const mods = (n: number): string => n + ' ' + plural(n, ['модуль', 'модуля', 'модулей']);
  if (p.panel.type === 'fuse' && !a.swap) rows.push({ id: 'type', k: adds ? 'bad' : 'adv', title: 'Щиток с пробками', text: 'Модульные автоматы и УЗО в него не поставить. Замените щиток.', ref: 'СН 4.04.01-2019, п. 16.3.3' });
  else if (p.panel.type === 'old' && !a.swap) rows.push({ id: 'type', k: adds ? 'check' : 'adv', title: 'Щиток не модульный', text: 'Проверьте, есть ли DIN-рейка под новые аппараты.', ref: '', practice: true, ...(adds ? { need: 'есть ли в щитке DIN-рейка' } : {}) });
  const lost = p.lines.filter(l => l.act === 'keep' && !devOf(p, l));
  if (a.box === undefined) rows.push({ id: 'mods', k: adds ? 'check' : 'skip', title: 'Хватит ли места в щитке', text: 'После работ нужно ' + mods(a.used) + '.', ref: '', ...(adds ? { need: 'сколько модулей в корпусе' } : {}) });
  else if ((a.free as number) < 0) rows.push({ id: 'mods', k: 'bad', ...maybe, title: 'В щитке не хватает места', text: 'Нужно ' + mods(a.used) + ', в корпусе ' + a.box + '.', ref: '' });
  else if (lost.length && adds && !a.swap) rows.push({ id: 'mods', k: 'check', title: 'Хватит ли места в щитке', text: 'Не вписаны автоматы линий: ' + lost.map(lineName).join(', ') + '.', ref: '', need: 'все аппараты в щитке' });
  else rows.push({ id: 'mods', k: 'ok', ...maybe, title: 'Место в щитке есть', text: 'Занято ' + a.used + ' из ' + mods(a.box) + ', свободно ' + a.free + '.', ref: '' });
  const input = inputOf(p);
  p.devs.filter(d => d.kind === 'rcd' && live(d) && (d.to?.In ?? known(d)) !== undefined).forEach(d => {
    const under = p.lines.filter(l => d.lines?.includes(l.id) && l.act !== 'off').map(l => breakerOf(p, l).In ?? 0);
    const top = Math.max(0, ...under);
    const In = (d.to?.In ?? known(d)) as number;
    if (In < top && (input === undefined || In < input)) rows.push({ id: 'rcd:' + d.id, k: 'bad', title: 'УЗО ' + In + ' А меньше автомата под ним', text: 'Под ним стоит автомат ' + top + ' А, при перегрузке УЗО сгорит раньше. Нужно не меньше ' + top + ' А.', ref: 'ТКП 339-2022' });
  });
  return rows;
}

export const inputDev = (p: Part): PartDev | undefined => p.devs.find(d => d.kind === 'in' && live(d));
export const inputOf = (p: Part): number | undefined => {
  const d = inputDev(p);
  return d?.to?.In ?? known(d);
};

export interface InputLoad {
  lo: number;
  hi: number;
  unknown: PartLine[];
}

export function inputLoad(p: Part): InputLoad {
  let lo = 0;
  let hi = 0;
  const unknown: PartLine[] = [];
  for (const l of p.lines) {
    if (l.act === 'off') continue;
    const apps = toApps(l.apps);
    const line = asLine(p, l);
    const w = apps.length ? demand(apps).w : l.act !== 'keep' && line.perSocket ? Number(line.sockets) * Number(line.perSocket) : 0;
    lo += w;
    hi += w;
    if (l.act !== 'keep' || l.apps.some(a => a.was)) continue;
    unknown.push(l);
    const In = known(devOf(p, l));
    hi += In === undefined ? Infinity : In * (l.three && p.net.supply === 3 ? Math.sqrt(3) * 400 : 230);
  }
  return { lo: lo * p.net.ko, hi: hi * p.net.ko, unknown };
}

const whichUnknown = (u: PartLine[]): string => 'приборы на линиях: ' + u.map(lineName).join(', ');

export function checkInput(p: Part): PartRow[] {
  const rows: PartRow[] = [];
  const In = inputOf(p);
  const load = inputLoad(p);
  const adds = p.lines.some(l => l.act === 'new' || (l.act !== 'off' && l.apps.some(a => !a.was)));
  const soft = load.unknown.length > 0;
  const { net } = p;
  const amp1 = (w: number): number => w / 230;
  const amp3 = (w: number): number => w / (Math.sqrt(3) * 400);
  const d = inputDev(p);
  const maybe = d?.sure === 'maybe' && !d.to?.In ? { maybe: true as const } : {};
  if (In === undefined) rows.push({ id: 'in', k: adds ? 'check' : 'skip', title: 'Хватит ли ввода', text: 'Номинал вводного автомата неизвестен.', ref: 'ТКП 339-2022', ...(adds ? { need: 'номинал вводного автомата' } : {}) });
  else {
    const lo = net.supply === 3 ? amp3(load.lo) : amp1(load.lo);
    const hi = net.supply === 3 ? amp3(load.hi) : amp1(load.hi);
    const base = { id: 'in', ref: 'ТКП 339-2022', ...(soft ? { practice: true as const } : {}) };
    if (lo > In) rows.push({ ...base, ...maybe, k: 'bad', title: 'Ввода не хватает', text: 'Нужно не меньше ' + trim0(apart(lo, In)[0]) + ' А, вводной автомат ' + In + ' А.' });
    else if (hi > In) rows.push({ ...base, k: 'check', title: 'Хватит ли ввода', text: 'Известная нагрузка ' + amps(lo) + (Number.isFinite(hi) ? ', в худшем случае ' + amps(hi) : '') + ', вводной ' + In + ' А.', need: whichUnknown(load.unknown) });
    else if (net.supply === 3 && amp1(load.hi) > In) rows.push({ ...base, k: 'check', title: 'Хватит ли ввода по фазам', text: 'При равной нагрузке фаз ' + amps(hi) + ', вводной ' + In + ' А. Как разложены старые линии, неизвестно.', need: 'ток по фазам' });
    else rows.push({ ...base, ...maybe, k: 'ok', title: 'Ввода хватает', text: 'Не больше ' + amps(hi) + ' с Ко ' + fs(net.ko) + ', вводной ' + In + ' А.' });
  }
  if (net.alloc === undefined) rows.push({ id: 'alloc', k: adds ? 'check' : 'skip', title: 'Выделенная мощность неизвестна', text: 'Посмотрите в договоре с энергоснабжающей организацией.', ref: '', ...(adds ? { need: 'выделенная мощность' } : {}) });
  else {
    const lim = net.alloc * 1000;
    const base = { id: 'alloc', ref: '' };
    if (load.lo > lim) rows.push({ ...base, k: 'bad', title: 'Больше выделенной мощности', text: apart(load.lo / 1000, net.alloc).map(trim0).join(' кВт из ') + ' кВт.' });
    else if (load.hi > lim) rows.push({ ...base, k: 'check', title: 'Хватит ли выделенной мощности', text: 'Известная нагрузка ' + kw(load.lo) + ' из ' + kw(lim) + '.', need: whichUnknown(load.unknown) });
    else rows.push({ ...base, k: 'ok', title: 'Выделенной мощности хватает', text: 'Не больше ' + kw(load.hi) + ' из ' + kw(lim) + '.' });
  }
  if (In !== undefined) {
    const sec = net.sure === 'no' ? undefined : net.sec;
    const metal = net.sure === 'no' ? undefined : net.metal;
    const a = metal && sec ? ampOf(metal, sec, net.supply === 3) : undefined;
    const soft2 = net.sure === 'maybe' ? { maybe: true as const } : {};
    if (a === undefined) rows.push({ id: 'incab', k: adds || !!d?.to?.In ? 'check' : 'skip', title: 'Кабель ввода неизвестен', text: 'Выдержит ли он вводной ' + In + ' А, не видно.', ref: ampRef(metal, sec), ...(adds || d?.to?.In ? { need: 'материал и сечение кабеля ввода' } : {}) });
    else rows.push(In > a
      ? { id: 'incab', k: 'bad', ...soft2, title: 'Вводной велик для кабеля ввода', text: 'Кабель держит ' + a + ' А, вводной ' + In + ' А.', ref: ampRef(metal, sec) }
      : { id: 'incab', k: 'ok', ...soft2, title: 'Кабель ввода защищён', text: 'Держит ' + a + ' А, вводной ' + In + ' А.', ref: ampRef(metal, sec) });
    const top = Math.max(0, ...p.lines.filter(l => l.act !== 'off').map(l => breakerOf(p, l).In ?? 0));
    if (top && ALL_STEPS.indexOf(In) < ALL_STEPS.indexOf(top) + 2) rows.push({ id: 'sel', k: 'adv', title: 'Вводной близок к автомату линии', text: 'Вводной ' + In + ' А и линия ' + top + ' А: при замыкании может отключиться вся квартира. Нужны две ступени разницы.', ref: 'СН 4.04.01-2019, п. 10.5' });
  }
  return rows;
}

export interface PartCheck {
  state: PartState | 'empty';
  maybe: boolean;
  lines: Map<string, LineCheck>;
  input: PartRow[];
  panel: PartRow[];
}

export function checkPart(p: Part, at?: number): PartCheck {
  const lines = new Map(p.lines.map(l => [l.id, checkLine(p, l, at)]));
  const input = checkInput(p);
  const panel = checkPanel(p);
  const all = [...input, ...panel, ...[...lines.values()].flatMap(l => l.rows)];
  return { state: !p.lines.length && !p.devs.length ? 'empty' : stateOf(all), maybe: all.some(r => r.maybe), lines, input, panel };
}

export interface PartNeed {
  text: string;
  where: string[];
}

export function needsOf(p: Part, c: PartCheck = checkPart(p)): PartNeed[] {
  const out = new Map<string, string[]>();
  const put = (rows: PartRow[], where: string): void => rows.forEach(r => {
    if (r.k !== 'check' || !r.need) return;
    const list = out.get(r.need) ?? [];
    if (where && !list.includes(where)) list.push(where);
    out.set(r.need, list);
  });
  put([...c.input, ...c.panel], '');
  p.lines.forEach(l => put(c.lines.get(l.id)?.rows ?? [], lineName(l)));
  return [...out].map(([text, where]) => ({ text, where }));
}
