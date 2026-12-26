import { plugNote, terminalTip } from './compat';
import { NO_ZONE } from './zonelist';
import type { Appliance, BoxType, Calc, Cfg, CfgN, Device, InCable, Line, LineResult, Phase, Poles, RcdType, Row, SubInput, Uzo, UzoSet } from './types';
import { autoIcu, normUzoSet, poleMod, polesFor } from './devset';
import { isWalls } from './walls';
import { isBox, ALL_STEPS, isHeat, isTypeA, VR_STD, HEAT_PLUG_KW, SN_CH2_DATE, SN_CH2_AT, OUT10_AT, INS_MIN_MOHM, rcdTripMs, IZ, KO_LEGACY, koDefault, KZ_TIME, LEAK_FRACTION, LEAK_PER_A_MA, LOAD_WARN, INRUSH_RX, LONG_MIN_IN, LONG_RX, STOVE_MIN_IN, isStove, MARGIN_MAX, MOTOR_COS, MOTOR_RX, RCD10_MAX_IN, RCD_STD_REF, IN_CABLE, LEAK_PER_M_MA, PE_MAX_S, RHO, RHO_20, RHO_HOT_K, RCD_STD, ROWLEN, SECTIONS, SINGLE_INPUT_KW, SIZES, STD, STD_IN, TRIP_MULT, TYPES } from './norms';
import { fmt, fs, pn } from './format';
import type { Weak } from './weak';
import { weakCalc, weakStarted } from './weak';
import type { FloorRoom } from './floor';
import { floorCalc } from './floor';
import { measHints } from './measure';
import { houseCalc, houseDrop, houseTips } from './house';
import { evNotes } from './ev';
import { inPoles, spdName, spdType } from './protection';
import { FEED_DROP_MAX, boardCfg, boardLines, boardName, feedThree, hasBoards, mainLines } from './boards';

export function cfgN(c: Cfg, at: number = Date.now()): CfgN {
  return {
    supply: Number(c.supply) === 3 ? 3 : 1,
    method: c.method === 'open' ? 'open' : 'wall',
    drop: 0,
    ko: Math.min(1, Math.max(0.3, c.ko === '' ? koDefault(c.obj === 'house') : pn(c.ko, KO_LEGACY))),
    k: Math.min(1, Math.max(0.5, pn(c.k, 0.9))),
    alloc: Math.max(0.5, pn(c.alloc, 15)),
    safe: c.minS !== 'norm',
    zs: Math.min(2, Math.max(0.05, pn(c.zs, 0.3))),
    feeder: Math.min(3, Math.max(0, pn(c.feeder, 0))),
    rcdMode: c.prot === 'rcd',
    box: boxOf(c),
    boxAuto: !isBox(c.box),
    inCable: c.inCable === 'frls' || c.inCable === 'nym' ? (c.inCable as InCable) : 'vvg',
    spd: c.spd === 'on',
    vr: c.vr === 'on',
    afdd: c.afdd === 'sock' || c.afdd === 'all' ? c.afdd : 'off',
    margin: Math.min(MARGIN_MAX, Math.max(1, pn(c.margin, 1))),
    grpCable: c.grpCable === 'frls' || c.grpCable === 'nym' ? (c.grpCable as InCable) : 'vvg',
    house: c.obj === 'house',
    sip: Math.min(500, Math.max(0, pn(c.sip, 0))),
    rz: measOf(c.rz),
    sn2: at >= SN_CH2_AT,
    out10: at >= OUT10_AT,
    uzoSet: normUzoSet(c.uzoSet) ?? {},
    haveBox: c.haveBox === 'on',
    haveIn: c.haveIn === 'on',
    walls: isWalls(c.walls) ? c.walls : 'brick'
  };
}

const boxOf = (c: Cfg): BoxType => (isBox(c.box) ? c.box : (c.method === 'open' ? 'surface' : 'brick'));

const measOf = (v: unknown): number | null => {
  if (v === undefined || v === null || String(v).trim() === '') return null;
  const x = pn(v, NaN);
  return Number.isFinite(x) ? x : null;
};

export const appW = (a: Appliance): number => Math.max(0, pn(a.w, 0)) * (a.m !== undefined ? Math.max(0, pn(a.m, 0)) : 1) * Math.max(0, pn(a.n, 0));
export const appCos = (a: Appliance): number => {
  const v = pn(a.cos, 0);
  if (v >= 0.3 && v <= 1) return v;
  return MOTOR_RX.test(a.name) ? MOTOR_COS : 1;
};
export const appVA = (a: Appliance): number => appW(a) / appCos(a);

function cosTips(live: Appliance[], tips: string[]): void {
  live.forEach(a => {
    const v = pn(a.cos, 0);
    if (v > 0 && (v < 0.3 || v > 1)) tips.push('cos φ ' + fs(v) + ' у «' + (a.name.trim() || 'прибор') + '» вне диапазона 0,3–1: в расчёт взят ' + fs(appCos(a)) + '. Проверьте значение по паспорту прибора.');
  });
}

export const lineRcd = (l: Pick<Line, 'prot'>, c: Pick<CfgN, 'rcdMode'>): boolean => (l.prot === 'rcd' || l.prot === 'rcbo' ? l.prot === 'rcd' : c.rcdMode);

export const phaseKey = (l: Line, three: boolean): Phase => (three ? '3' : l.phase === 'L2' || l.phase === 'L3' ? l.phase : 'L1');

export function demand(apps: Appliance[]): { w: number; va: number } {
  const live = apps.filter(a => appW(a) > 0);
  const base = live.filter(a => !a.alt);
  const alt = live.filter(a => a.alt);
  const top = (of: (a: Appliance) => number): number => alt.reduce((m, a) => Math.max(m, of(a)), 0);
  const w = base.reduce((s, a) => s + appW(a), 0) + top(appW);
  const va = base.reduce((s, a) => s + appVA(a), 0) + top(appVA);
  return { w, va };
}

export const appBr = (a: Appliance): number => Math.max(0, pn(a.br, 0));
export const has = (l: Pick<Line, 'have'>, k: 'dev' | 'cab'): boolean => !!l.have?.includes(k);
export const zoneOf = (l: Line): string => (l.zone ?? '').trim() || NO_ZONE;

export function loopOhm(S: number, len: number): number {
  const pe = Math.min(S, PE_MAX_S);
  return RHO_20 * RHO_HOT_K * len * (1 / S + 1 / pe);
}

export function shortCircuit(S: number, len: number, zs: number): number {
  return 230 / (zs + loopOhm(S, len));
}

export const vrRating = (inIn: number): number | null => VR_STD.find(x => x >= inIn) ?? null;

const acNote = (what: string, apps: Appliance[]): string => {
  const names = apps.map(a => a.name.trim().toLowerCase()).filter((v, i, arr) => arr.indexOf(v) === i);
  return what + ' тип AC, заданный вами, может не сработать от пульсирующего тока утечки: ' + names.join(', ') + '. Возьмите тип A, F или B.';
};

export const needs10 = (l: Line, c: CfgN): boolean => !!l.wet || (!!c.out10 && !!l.out && l.type === 'socket');

export interface Feed {
  inst: number;
  P: number;
  I: number;
  In: number | null;
}

export function calcLine(l: Line, c: CfgN, zoneMa?: number, feed?: Feed): LineResult {
  const t = l.feed ? { ...TYPES.power, rcd: false } : TYPES[l.type];
  const nSock = l.type === 'socket' ? Math.max(0, Math.round(pn(l.sockets, 0))) : 0;
  const sockW = nSock * Math.max(0, pn(l.perSocket, 0));
  const pInst = feed ? feed.inst : l.apps.reduce((s, a) => s + appW(a), 0) + sockW;
  const dm = demand(l.apps);
  const main = Math.max(0, pn(l.len, 0));
  const live = l.apps.filter(a => appW(a) > 0);
  const run = l.byPlan;
  const len = main + (run ? run.far : live.reduce((m, a) => Math.max(m, appBr(a)), 0));
  const cable = main + (run ? run.br.reduce((s, m) => s + m, 0) : live.reduce((s, a) => s + appBr(a) * Math.max(1, Math.round(pn(a.n, 1))), 0));
  const three = c.supply === 3 && l.type === 'power' && l.phase === '3';
  const pd = feed ? feed.P : dm.w + sockW;
  const va = dm.va + sockW;
  const cos = va > 0 ? pd / va : 1;
  const I = feed ? feed.I : three ? va / (Math.sqrt(3) * 400) : va / 230;
  const lim0 = l.feed ? FEED_DROP_MAX : (l.type === 'light' || c.light ? 3 : 5) + Math.min(0.5, Math.max(0, len - 100) * 0.005);
  const lim = Math.max(0.5, lim0 - c.feeder);
  const own = l.feed ? lim : Math.max(0, lim0 - c.feeder);
  const underUzo = lineRcd(l, c);
  const rcbo = t.rcd && !underUzo;
  const ma = !t.rcd ? 0 : (zoneMa ?? (needs10(l, c) ? 10 : 30));
  const aApps = live.filter(a => isTypeA(a.name));
  const rcdA = t.rcd && aApps.length > 0;
  const arc = !three && (c.afdd === 'all' || (c.afdd === 'sock' && l.type === 'socket'));
  const arcSkip = three && c.afdd === 'all';
  const d = l.dev ?? {};
  const curve = d.curve ?? t.curve;
  const autoPoles: Poles = three ? (rcbo ? '4P' : '3P') : (rcbo || arc ? '1P+N' : '1P');
  const pls = d.poles && polesFor(three, rcbo).includes(d.poles) ? d.poles : autoPoles;
  const mod = Math.max(poleMod(pls), arc ? 2 : 1);
  const rcdT: RcdType = rcbo && d.rt ? d.rt : (rcdA ? 'A' : 'AC');
  const r: LineResult = {
    limit: own, pInst, pd, I, three, len, cos, load: 0, cab: IN_CABLE[c.grpCable], notes: [], tips: [], status: 'ok', rcd: t.rcd, rcbo, rcdA, rcdT, poles: pls, icu: d.icu ?? null, brand: d.brand ?? '', arc, zone: underUzo ? zoneOf(l) : '', uzo: null, cable, sockets: nSock,
    ma, curve, In: null, S: null, drop: 0, empty: false,
    mod, ik: 0, ikNeed: 0, ikSrc: 'calc',
    zsMeas: null, insMeas: null, leakMeas: null, leakLim: 0, leakEst: 0, rcdMeas: null, rcdLim: 0
  };
  if (pInst <= 0) {
    r.empty = true;
    r.I = 0;
    r.pd = 0;
    return r;
  }
  const longMin = l.type === 'power' && live.some(a => LONG_RX.test(a.name)) ? LONG_MIN_IN : 0;
  const need = Math.max(I * c.margin, t.minIn, longMin, feed?.In ?? 0);
  const autoIn = STD.find(x => x >= need) ?? STD.find(x => x >= Math.max(I, t.minIn, longMin)) ?? null;
  r.In = STD.find(x => x >= need) ?? null;
  if (d.In) {
    r.In = d.In;
    if (d.In < I) {
      r.status = 'bad';
      r.notes.push('Автомат ' + curve + d.In + ', заданный вами, меньше тока группы ' + fmt(I, 1) + ' А: он будет отключаться от перегрузки' + (autoIn ? '. Возьмите автомат не меньше ' + autoIn + ' А' : '') + ' (ГОСТ 30331.5-95, п. 433.2: Iрасч ≤ In ≤ Iдоп).');
    } else if (autoIn && d.In < autoIn) {
      r.tips.push('Автомат ' + curve + d.In + ', заданный вами, меньше подобранного ' + curve + autoIn + ' с учётом запаса и наименьшего тока для этого типа группы.');
    }
  } else if (!r.In && I <= STD[STD.length - 1]) {
    r.In = STD.find(x => x >= Math.max(I, t.minIn, longMin, Math.min(STD[STD.length - 1], feed?.In ?? 0))) ?? null;
    if (r.In && c.margin > 1 && I * c.margin > STD[STD.length - 1]) r.tips.push('Запас по автомату ×' + fs(c.margin) + ' не помещается в ряд до ' + STD[STD.length - 1] + ' А: автомат ' + curve + r.In + ' подобран по току группы без запаса. Разделите нагрузку, если запас нужен.');
  }
  if (feed?.In && r.In && r.In < feed.In) {
    if (r.status !== 'bad') r.status = 'warn';
    r.notes.push('Автомат питания ' + curve + r.In + ' меньше вводного автомата подщитка C' + feed.In + ': при перегрузке он отключит подщиток целиком раньше вводного. Разделите самую мощную группу подщитка' + (three ? '' : ' или питайте его тремя фазами') + '.');
  }
  const inrush = live.filter(a => INRUSH_RX.test(a.name));
  if (curve === 'B' && inrush.length) r.tips.push('Пусковой ток ' + inrush.map(a => '«' + a.name.trim() + '»').join(', ') + ' в 5–7 раз больше рабочего и может отключить автомат с кривой B при пуске' + (r.In && 230 / (pn(l.meas?.zs, 0) || c.zs) < TRIP_MULT.C * r.In
    ? '. Кривая C здесь не подходит: тока короткого замыкания для неё не хватит. Поставьте плавный пуск или меньший автомат, если хватает по току.'
    : ': возьмите кривую C (ГОСТ IEC 60898-1: B отключает мгновенно от 3–5 In, C от 5–10 In).'));
  if (!r.In) {
    r.status = 'bad';
    r.notes.push('Ток линии больше 63 А. Разделите нагрузку на несколько групп.');
    return r;
  }
  const tbl = IZ[c.method][three ? 3 : 1];
  const minS = c.safe ? t.minS : 1.5;
  let i = SECTIONS.findIndex((s, k) => s >= minS && tbl[k] * c.k >= (r.In as number));
  if (i < 0) {
    r.status = 'bad';
    r.In = null;
    r.notes.push('Кабель до 35 мм² не выдерживает такую нагрузку. Разделите её на несколько групп.');
    return r;
  }
  const base = i;
  const dropAt = (k: number): number =>
    (three ? Math.sqrt(3) * RHO * len * I / (SECTIONS[k] * 400) : 2 * RHO * len * I / (SECTIONS[k] * 230)) * 100;
  while (dropAt(i) > lim && i < SECTIONS.length - 1) i++;
  const afterDrop = i;
  r.ikNeed = TRIP_MULT[curve] * r.In;
  const netShort = 230 / c.zs < r.ikNeed;
  const kzOk = (k: number): boolean => len === 0 || netShort || shortCircuit(SECTIONS[k], len, c.zs) >= r.ikNeed;
  while (!kzOk(i) && i < SECTIONS.length - 1) i++;
  r.S = SECTIONS[i];
  const noFit = i > afterDrop && l.type !== 'power' && r.S > 4;
  r.drop = dropAt(i);
  r.ik = len === 0 ? 0 : shortCircuit(r.S, len, c.zs);
  const zm = pn(l.meas?.zs, 0);
  if (zm > 0) {
    r.zsMeas = zm;
    r.ik = 230 / zm;
    r.ikSrc = 'meas';
  }
  if (afterDrop > base) {
    if (r.status !== 'bad') r.status = 'warn';
    r.notes.push('Сечение увеличено с ' + fs(SECTIONS[base]) + ' до ' + fs(SECTIONS[afterDrop]) + ' мм² из-за падения напряжения на длине ' + fmt(len, 0) + ' м.');
  }
  if (i > afterDrop) {
    if (r.status !== 'bad') r.status = 'warn';
    r.notes.push('Сечение увеличено до ' + fs(r.S) + ' мм², чтобы автомат отключил короткое замыкание за ' + fs(KZ_TIME) + ' с.' + (noFit ? ' Такой кабель не заходит в клеммы розеток и выключателей: сократите линию' + (curve !== 'B' ? ' или возьмите автомат с кривой B' : '') + '.' : ''));
  }
  if (netShort && r.ikSrc !== 'meas') {
    r.status = 'bad';
    r.notes.push('Петля сети ' + fmt(c.zs, 2) + ' Ом велика: даже у щитка ток короткого замыкания ' + fmt(230 / c.zs, 0) + ' А меньше ' + fmt(r.ikNeed, 0) + ' А, и более толстый кабель не поможет. Замерьте петлю на вводе; защиту от поражения здесь обеспечивает УЗО или дифавтомат, он обязателен. Возьмите автомат с кривой B или меньший номинал.');
  } else if ((len > 0 || r.zsMeas !== null) && r.ik < r.ikNeed) {
    r.status = 'bad';
    r.notes.push(r.ikSrc === 'meas'
      ? 'По замеру петли ' + fmt(r.zsMeas as number, 2) + ' Ом ток короткого замыкания ' + fmt(r.ik, 0) + ' А меньше ' + fmt(r.ikNeed, 0) + ' А: автомат не обеспечит отключение за ' + fs(KZ_TIME) + ' с (ТКП 339-2022, п. 4.4.28.5).'
      : 'Ток короткого замыкания в конце линии ' + fmt(r.ik, 0) + ' А меньше ' + fmt(r.ikNeed, 0) + ' А: автомат может не отключить линию за ' + fs(KZ_TIME) + ' с. Сократите линию.');
  }
  const ikMax = 230 / c.zs;
  if (r.icu !== null && r.icu * 1000 < ikMax) {
    r.status = 'bad';
    r.notes.push('Отключающая способность ' + fs(r.icu) + ' кА, заданная вами, меньше тока короткого замыкания у щитка ' + fmt(ikMax / 1000, 1) + ' кА при петле сети ' + fmt(c.zs, 2) + ' Ом: автомат может не отключить КЗ. Возьмите аппарат на ' + fs(autoIcu(c.zs)) + ' кА и выше (ГОСТ IEC 60898-1).');
  }
  if (rcbo && d.rt === 'AC' && rcdA) {
    r.status = r.status === 'bad' ? 'bad' : 'warn';
    r.notes.push(acNote('Дифавтомат', aApps));
  }
  if (r.rcd) {
    r.leakLim = r.ma * LEAK_FRACTION;
    r.leakEst = cable * LEAK_PER_M_MA + I * LEAK_PER_A_MA;
    const lm = measOf(l.meas?.leak);
    if (lm !== null && lm >= 0) r.leakMeas = lm;
    if (r.leakMeas !== null && r.leakMeas > r.leakLim) {
      r.status = 'bad';
      r.notes.push('Ток утечки ' + fmt(r.leakMeas, 1) + ' мА больше трети уставки УЗО (' + fmt(r.leakLim, 1) + ' мА): возможны ложные отключения (СН 4.04.01-2019, п. 16.3.7).');
    } else if (rcbo && r.leakMeas === null && r.leakEst > r.leakLim) {
      r.tips.push('Оценка утечки линии с приборами около ' + fmt(r.leakEst, 1) + ' мА больше трети уставки УЗО (' + fmt(r.leakLim, 1) + ' мА, СН 4.04.01-2019, п. 16.3.7). Оценка по 0,4 мА на 1 А нагрузки без данных изготовителя: замерьте утечку при приёмке.');
    }
    r.rcdLim = rcdTripMs(r.ma);
    const tm = pn(l.meas?.rcd, 0);
    if (tm > 0) {
      r.rcdMeas = tm;
      if (tm > r.rcdLim) {
        r.status = 'bad';
        r.notes.push('УЗО отключилось за ' + fmt(tm, 0) + ' мс при номинальном дифференциальном токе, допустимо не более ' + fmt(r.rcdLim, 0) + ' мс (' + RCD_STD_REF + (r.ma > 30 ? ', селективное УЗО типа S' : ', УЗО общего типа') + '). Замените аппарат.');
      }
    }
  }
  const im = measOf(l.meas?.ins);
  if (im !== null && im >= 0) {
    r.insMeas = im;
    if (im < INS_MIN_MOHM) {
      r.status = 'bad';
      r.notes.push('Сопротивление изоляции ' + fmt(im, 2) + ' МОм меньше ' + fs(INS_MIN_MOHM) + ' МОм (ТКП 339-2022, п. 4.4.26.1, табл. 4.4.46).');
    }
  }
  if (r.drop > own + 1e-9) {
    r.status = 'bad';
    r.notes.push(own < lim
      ? 'Потеря напряжения до щитка ' + fmt(c.feeder, 1) + ' % и в группе ' + fmt(r.drop, 1) + ' % вместе больше ' + fmt(lim0, 1) + ' % (СН 4.04.01-2019, п. 9.14). Уменьшите потерю до щитка: увеличьте сечение питающей линии.'
      : 'Падение напряжения выше допустимого даже на сечении 35 мм². Сократите линию.');
  }
  const plug = l.type === 'socket' && plugNote(live, a => appVA(a) / Math.max(1, Math.round(pn(a.n, 1))) / 230);
  if (plug) {
    r.status = r.status === 'bad' ? 'bad' : 'warn';
    r.notes.push(plug);
  }
  const term = noFit ? '' : terminalTip(l.type, r.S);
  if (term) r.tips.push(term);
  r.load = r.In ? I / r.In : 0;
  if (r.load > LOAD_WARN) r.tips.push('Автомат загружен на ' + fmt(r.load * 100, 0) + ' %. В плотно собранном щитке автоматы нагреваются и могут отключаться раньше номинала: задайте запас по автомату в параметрах сети.');
  const plain = STD.find(x => x >= Math.max(I * c.margin, t.minIn));
  if (longMin && plain !== undefined && plain < LONG_MIN_IN) r.tips.push('Автомат не меньше ' + LONG_MIN_IN + ' А для стиральной, сушильной и посудомоечной машины, водонагревателя: длительная нагрузка с нагревателем.');
  if (!c.house && r.In && r.In < STOVE_MIN_IN && live.some(a => isStove(a.name))) r.tips.push('Линия электроплиты в квартире: розетка и автомат нужны не меньше ' + STOVE_MIN_IN + ' А, сейчас ' + r.In + ' А (СН 4.04.01-2019, п. 11.19). Номинал меняется в разделе «Аппарат».');
  if (r.rcd && r.ma === 10 && r.In > RCD10_MAX_IN) {
    r.status = r.status === 'bad' ? 'bad' : 'warn';
    r.notes.push((r.rcbo ? 'Дифавтоматы' : 'УЗО') + ' на 10 мА выпускаются на ток до ' + RCD10_MAX_IN + ' А, а группе нужен автомат ' + r.In + ' А. Разделите нагрузку на несколько групп' + (c.supply === 3 && l.type === 'power' && !three ? ' или переведите прибор на трёхфазную группу' : '') + '.');
  }
  if (l.type === 'socket' && r.In > 16) {
    r.status = r.status === 'bad' ? 'bad' : 'warn';
    r.notes.push('Для розеточной группы это много. Вынесите мощные приборы в отдельные линии.');
  }
  if (len === 0) {
    r.status = r.status === 'bad' ? 'bad' : 'warn';
    r.notes.push('Укажите длину линии, иначе падение напряжения не проверяется.');
  }
  if (rcdA) {
    const names = aApps.map(a => a.name.trim().toLowerCase()).filter((v, i, arr) => arr.indexOf(v) === i);
    r.tips.push('УЗО типа A: ' + names.join(', ') + (names.length > 1 ? ' дают' : ' даёт') + ' пульсирующий ток утечки, на который УЗО типа AC может не сработать.');
  }
  if (arcSkip) r.tips.push('УЗДП не ставится: трёхфазная линия, защита от дугового пробоя в расчёте только для однофазных групп.');
  evNotes(l, live, three, r);
  cosTips(live, r.tips);
  const heat = live.filter(a => isHeat(a.name));
  if (heat.length) {
    if (live.length > heat.length) {
      r.status = r.status === 'bad' ? 'bad' : 'warn';
      r.notes.push('Водонагреватель и приборы отопления подключают отдельной линией от квартирного щитка, без других приборов (СН 4.04.01-2019, п. 14.4).');
    }
    const big = heat.some(a => Math.max(0, pn(a.w, 0)) * (a.m !== undefined ? Math.max(0, pn(a.m, 0)) : 1) > HEAT_PLUG_KW * 1000);
    if (c.sn2) r.notes.push('Водонагреватель и приборы отопления подключают неразъёмно, без вилки и розетки (СН 4.04.01-2019 с изм. № 2, п. 14.4).');
    else (big ? r.notes : r.tips).push((big ? 'Прибор мощнее ' + HEAT_PLUG_KW + ' кВт: подключение неразъёмное, без вилки и розетки (СН 4.04.01-2019, п. 14.4). ' : '') + 'С ' + SN_CH2_DATE + ' по изменению № 2 к СН 4.04.01-2019 (п. 14.4) водонагреватели и приборы отопления любой мощности подключают неразъёмно, без вилки и розетки.');
  }
  if (main <= 0) {
    r.status = r.status === 'bad' ? 'bad' : 'warn';
    r.notes.push('Длина линии не указана: потеря напряжения и петля фаза-нуль посчитаны только по отводам от коробки. Впишите длину до распредкоробки или всю длину линии от щитка.');
  }
  return r;
}

export interface Slot {
  row: number;
  col: number;
}

export function layout(devs: Device[], rl: number): Slot[] {
  const out: Slot[] = [];
  let row = 0;
  let col = 0;
  devs.forEach((d, i) => {
    let block = d.mod;
    if (d.kind === 'uzo') {
      for (let j = i + 1; j < devs.length && devs[j].kind === 'mcb' && devs[j].zone === d.zone; j++) block += devs[j].mod;
    }
    if (col > 0 && (col + d.mod > rl || (block <= rl && col + block > rl))) {
      row++;
      col = 0;
    }
    out.push({ row, col });
    col += d.mod;
  });
  return out;
}

export function pack(devs: Device[], rl: number): number {
  if (!devs.length) return 0;
  const s = layout(devs, rl);
  const last = s[s.length - 1];
  return last.row * rl + last.col + devs[devs.length - 1].mod;
}

export const WET_SFX = ' (10 мА)';

function uzoLoad(rows: { l: Line; r: LineResult }[], supply: CfgN['supply']): number {
  if (supply === 1) return rows.reduce((s, x) => s + x.r.I, 0);
  const ph = { L1: 0, L2: 0, L3: 0 };
  rows.forEach(({ l, r }) => {
    if (r.three) (['L1', 'L2', 'L3'] as const).forEach(k => { ph[k] += r.I; });
    else ph[phaseKey(l, false) as 'L1' | 'L2' | 'L3'] += r.I;
  });
  return Math.max(ph.L1, ph.L2, ph.L3);
}

const ownSet = (c: CfgN, k: string): UzoSet | undefined => (c.uzoSet && Object.prototype.hasOwnProperty.call(c.uzoSet, k) ? c.uzoSet[k] : undefined);

const uzoSetOf = (c: CfgN, z: string, l: Line): UzoSet => ownSet(c, z) ?? ownSet(c, zoneOf(l)) ?? {};

const zoneMa = (rs: LineResult[], ls: Line[], c: CfgN): number => (ls.some((l, i) => needs10(l, c) && rs[i].rcd) ? 10 : 30);

const feedOf = (l: Line, subs?: Map<string, Calc>): Feed | undefined => {
  if (!l.feed) return undefined;
  const s = subs?.get(l.id);
  return { inst: s?.sumInst ?? 0, P: s?.P ?? 0, I: s?.Itot ?? 0, In: s?.inIn ?? null };
};

function planUzos(lines: Line[], c: CfgN, subs?: Map<string, Calc>): { rows: Row[]; uzos: Uzo[] } {
  const first = lines.map(l => calcLine(l, c, undefined, feedOf(l, subs)));
  if (!first.some(r => r.rcd && !r.rcbo)) return { rows: lines.map((l, i) => ({ l, r: first[i] })), uzos: [] };
  const order: string[] = [];
  const by = new Map<string, number[]>();
  const live = (i: number): boolean => !first[i].empty && !!first[i].In && first[i].rcd && !first[i].rcbo;
  const mixed = new Set(lines.filter((l, i) => live(i) && needs10(l, c)).map(zoneOf).filter(z => lines.some((l, i) => live(i) && !needs10(l, c) && zoneOf(l) === z)));
  const keyOf = (l: Line): string => zoneOf(l) + (needs10(l, c) && mixed.has(zoneOf(l)) ? WET_SFX : '');
  lines.forEach((l, i) => {
    if (!live(i)) return;
    const z = keyOf(l);
    if (!by.has(z)) {
      by.set(z, []);
      order.push(z);
    }
    (by.get(z) as number[]).push(i);
  });
  const maOf = new Map<string, number>();
  order.forEach(z => {
    const idx = by.get(z) as number[];
    maOf.set(z, zoneMa(idx.map(i => first[i]), idx.map(i => lines[i]), c));
  });
  const keyAt = new Map<number, string>();
  const order2: string[] = [];
  const by2 = new Map<string, number[]>();
  const put = (z: string, i: number): void => {
    if (!by2.has(z)) {
      by2.set(z, []);
      order2.push(z);
    }
    (by2.get(z) as number[]).push(i);
    keyAt.set(i, z);
  };
  order.forEach(z => {
    const idx = by.get(z) as number[];
    const ma = maOf.get(z) as number;
    const at = (ids: number[]): number => uzoLoad(ids.map(i => ({ l: lines[i], r: first[i] })), c.supply);
    if (ma !== 10 || at(idx) <= RCD10_MAX_IN) {
      idx.forEach(i => put(z, i));
      return;
    }
    const parts: number[][] = [];
    idx.forEach(i => {
      const last = parts[parts.length - 1];
      if (last && at([...last, i]) <= RCD10_MAX_IN) last.push(i);
      else parts.push([i]);
    });
    parts.forEach((g, k) => {
      const zk = parts.length > 1 ? z + ' · ' + (k + 1) : z;
      maOf.set(zk, ma);
      g.forEach(i => put(zk, i));
    });
  });
  const rows: Row[] = lines.map((l, i) => {
    const z = keyAt.get(i);
    if (z === undefined) return { l, r: first[i] };
    const r = calcLine(l, c, maOf.get(z));
    r.zone = z;
    return { l, r };
  });
  const uzos: Uzo[] = order2.map((z, k) => {
    const idx = by2.get(z) as number[];
    const rs = idx.map(i => rows[i].r);
    const sumIn = rs.reduce((s, r) => s + (r.In as number), 0);
    const maxIn = rs.reduce((m, r) => Math.max(m, r.In as number), 0);
    const phases = new Set(idx.map(i => phaseKey(lines[i], rows[i].r.three)));
    const four = c.supply === 3 && (rs.some(r => r.three) || phases.size > 1);
    const typeA = rs.some(r => r.rcdA);
    const load = uzoLoad(idx.map(i => rows[i]), c.supply);
    const need = Math.max(maxIn, load);
    const In = RCD_STD.find(x => x >= need) ?? RCD_STD[RCD_STD.length - 1];
    const ma = maOf.get(z) as number;
    const est = rs.filter(r => r.leakMeas === null);
    const leak = rs.reduce((s, r) => s + (r.leakMeas ?? 0), 0) + est.reduce((s, r) => s + r.cable * LEAK_PER_M_MA + r.I * LEAK_PER_A_MA, 0);
    idx.forEach(i => {
      const r = rows[i].r;
      r.uzo = k;
    });
    const tips: string[] = [];
    if (leak > ma * LEAK_FRACTION && est.length) {
      tips.push('Оценка суммарной утечки групп на УЗО «' + z + '» около ' + fmt(leak, 1) + ' мА больше трети уставки ' + ma + ' мА (СН 4.04.01-2019, п. 16.3.7). Оценка по 0,4 мА на 1 А нагрузки: замерьте утечку или разделите помещение на два УЗО.');
    } else if (leak > ma * LEAK_FRACTION) {
      idx.forEach(i => {
        const r = rows[i].r;
        r.status = r.status === 'bad' ? 'bad' : 'warn';
        r.notes.push('Суммарная утечка групп на УЗО «' + z + '» по замерам ' + fmt(leak, 1) + ' мА больше трети уставки ' + ma + ' мА (СН 4.04.01-2019, п. 16.3.7). Разделите помещение на два УЗО.');
      });
    }
    const set = uzoSetOf(c, z, lines[idx[0]]);
    const rt: RcdType = set.rt ?? (typeA ? 'A' : 'AC');
    const sel = !!set.sel;
    idx.forEach(i => {
      const r = rows[i].r;
      r.rcdT = rt;
      if (rt === 'AC' && r.rcdA) {
        r.status = r.status === 'bad' ? 'bad' : 'warn';
        r.notes.push(acNote('УЗО «' + z + '»', lines[i].apps.filter(a => appW(a) > 0 && isTypeA(a.name))));
      }
      if (sel && ma <= 30) {
        r.status = r.status === 'bad' ? 'bad' : 'warn';
        r.notes.push('Селективное УЗО (S) «' + z + '», заданное вами, отключает с задержкой: на ' + ma + ' мА оно не даёт дополнительной защиты от прикосновения (ТКП 339-2022 с изм. № 1, п. 4.3.18.5). Селективное ставят выше по цепи на 100 мА и больше, на помещение оставьте общий тип.');
      }
    });
    return { zone: z, In, ma, four, typeA, rt, sel, brand: set.brand ?? '', groups: idx, leak, sumIn, load, tips };
  });
  return { rows, uzos };
}

interface PanelEx {
  weak?: Weak;
  floor?: FloorRoom[];
  at?: number;
}

const subInput = (l: Line, r?: LineResult): SubInput => ({ name: boardName(l), away: !!l.feed?.away, In: r?.In ?? null, S: r?.S ?? null, drop: r?.drop ?? 0 });

export function calcAll(lines: Line[], cfg: Cfg, ex: PanelEx = {}): Calc {
  const main = mainLines(lines);
  const own = main.filter(l => l.feed);
  if (!own.length) return calcPanel(main, cfgN(cfg, ex.at), ex);
  const first = new Map(own.map(l => [l.id, calcPanel(boardLines(lines, l.id), { ...cfgN(boardCfg(cfg, l), ex.at), sub: subInput(l) })]));
  const a = calcPanel(main, cfgN(cfg, ex.at), ex, first);
  const subs = own.map(l => {
    const r = (a.rows.find(x => x.l.id === l.id) as Row).r;
    const c = cfgN(boardCfg(cfg, l), ex.at);
    const zs = r.zsMeas ?? a.c.zs + (r.S ? loopOhm(r.S, r.len) : 0);
    const s = calcPanel(boardLines(lines, l.id), { ...c, zs, feeder: a.c.feeder + r.drop, sub: subInput(l, r) });
    if (a.house) houseDrop(s.rows, a.house.sip);
    const st = new Map(s.rows.map(x => [x.l.id, x.r.status]));
    return { l, a: { ...s, inS: r.S, issues: issuesOf(s.rows), devs: s.devs.map(d => (d.lid ? { ...d, st: st.get(d.lid) } : d)) } };
  });
  return { ...a, subs };
}

const issuesOf = (rows: Row[]): number => rows.filter(x => !x.r.empty && x.r.status !== 'ok').length;

function calcPanel(lines: Line[], c: CfgN, ex: PanelEx = {}, subs?: Map<string, Calc>): Calc {
  const weak = ex.weak;
  const floor = (ex.floor ?? []).filter(r => floorCalc(r).ok);
  const { rows, uzos } = planUzos(lines, c, subs);
  if (c.house) rows.forEach(x => { if (!x.r.empty) houseTips(x.l, x.r.tips); });
  measHints(rows, c);
  const sumInst = rows.reduce((s, x) => s + x.r.pInst, 0);
  const sumD = rows.reduce((s, x) => s + x.r.pd, 0);
  const prio = prioPlan(rows);
  const P = (sumD - prio.pd) * c.ko;
  let phases: Calc['phases'] = null;
  let Itot: number;
  if (c.supply === 3) {
    const ph = { L1: 0, L2: 0, L3: 0 };
    rows.forEach(x => {
      const own = x.r.three ? subs?.get(x.l.id)?.phases : null;
      if (own) (['L1', 'L2', 'L3'] as const).forEach(k => { ph[k] += own[k]; });
      else if (x.r.three) {
        ph.L1 += x.r.I;
        ph.L2 += x.r.I;
        ph.L3 += x.r.I;
      } else {
        const key = x.l.phase === 'L2' || x.l.phase === 'L3' ? x.l.phase : 'L1';
        ph[key] += x.r.I;
      }
    });
    ph.L1 = (ph.L1 - prio.ph.L1) * c.ko;
    ph.L2 = (ph.L2 - prio.ph.L2) * c.ko;
    ph.L3 = (ph.L3 - prio.ph.L3) * c.ko;
    phases = ph;
    Itot = Math.max(ph.L1, ph.L2, ph.L3);
  } else {
    Itot = c.ko * (rows.reduce((s, x) => s + x.r.I, 0) - prio.I);
  }
  const maxLineIn = rows.reduce((m, x) => Math.max(m, x.r.In || 0), 0);
  const gi = maxLineIn > 0 ? ALL_STEPS.indexOf(maxLineIn) : -1;
  const selIn = gi >= 0 ? ALL_STEPS[gi + 2] : 0;
  const needIn = Math.max(Itot, selIn);
  const inIn = Itot > 0 ? (STD_IN.find(x => x >= needIn) ?? null) : null;
  const inStep = inIn && gi >= 0 ? ALL_STEPS.indexOf(inIn) - gi : 0;
  let inS: number | null = null;
  if (inIn) {
    const tbl = IZ[c.method][c.supply === 3 ? 3 : 1];
    const i = SECTIONS.findIndex((_s, k) => tbl[k] * c.k >= inIn);
    inS = i < 0 ? null : SECTIONS[i];
  }
  uzos.forEach(u => {
    const maxIn = u.groups.reduce((m, i) => Math.max(m, rows[i].r.In as number), 0);
    const need = Math.max(maxIn, inIn ? Math.min(u.load, inIn) : u.load);
    const auto = RCD_STD.find(x => x >= need) ?? RCD_STD[RCD_STD.length - 1];
    const set = uzoSetOf(c, u.zone, rows[u.groups[0]].l);
    u.In = set.In ?? auto;
    if (set.In && set.In < need) {
      u.groups.forEach(i => {
        const r = rows[i].r;
        r.status = 'bad';
        r.notes.push('УЗО «' + u.zone + '» ' + set.In + ' А, заданное вами, меньше ' + (maxIn >= need ? 'автомата ' + r.curve + maxIn + ' под ним' : 'тока нагрузки помещения ' + fmt(need, 0) + ' А') + ': УЗО не защищено от перегрузки. Возьмите УЗО на ' + auto + ' А.');
      });
    }
  });
  const house = c.house && !c.sub ? houseCalc(c, rows, Itot, inIn) : null;
  if (house) houseDrop(rows, house.sip);
  const devs: Device[] = [];
  if (inIn) devs.push({ kind: 'in', mod: c.supply === 3 ? 4 : 2, label: 'C' + inIn, sub: 'Ввод', title: 'Вводной автомат C' + inIn });
  if (inIn && c.vr) {
    const vr = vrRating(inIn);
    const n = c.supply === 3 ? 3 : 1;
    devs.push({ kind: 'vr', mod: 2 * n, label: vr ? vr + 'А' : 'РН', sub: n > 1 ? '3 × реле' : 'реле U', title: 'Реле контроля напряжения' + (n > 1 ? ', по одному на фазу' : '') + (vr ? ' ' + vr + ' А' : ', через контактор') });
    if (!vr) devs.push({ kind: 'vr', mod: c.supply === 3 ? 4 : 2, label: 'КМ' + contactorIn(inIn), sub: 'контактор', title: 'Контактор ' + inPoles(c) + ' ' + contactorIn(inIn) + ' А: отключает ввод по команде реле напряжения' });
  }
  if (prio.on) {
    const pName = prio.p.map(i => 'Г' + (i + 1)).join(', ');
    const sName = prio.s.map(i => 'Г' + (i + 1)).join(', ');
    devs.push({ kind: 'prio', mod: PRIO_MOD, label: 'РПН', sub: 'приоритет', title: 'Реле приоритета нагрузки: при работе ' + pName + ' отключает ' + sName });
    prio.s.forEach(i => {
      const r = rows[i].r;
      devs.push({ kind: 'prio', mod: r.three ? 4 : 2, label: 'КМ' + contactorIn(r.In ?? 0), sub: 'Г' + (i + 1), title: 'Контактор ' + (r.three ? '4P' : '2P') + ' ' + contactorIn(r.In ?? 0) + ' А: отключение Г' + (i + 1) + ' реле приоритета' });
    });
  }
  if (inIn && c.spd) devs.push({ kind: 'spd', mod: c.supply === 3 ? 4 : 2, label: 'УЗИП', sub: 'тип ' + spdType(c), title: spdName(c) });
  const groupDev = (x: Row, idx: number): Device => ({
    kind: x.r.rcbo ? 'rcd' : 'mcb',
    mod: x.r.mod,
    label: x.r.curve + x.r.In,
    sub: 'Г' + (idx + 1) + (x.r.rcbo ? ' ' + x.r.ma + 'мА' : ''),
    ...(x.r.arc ? { arc: true } : {}),
    ma: x.r.ma,
    title: 'Г' + (idx + 1) + ' ' + x.l.name,
    lid: x.l.id,
    zone: x.r.zone || undefined,
    ph: c.supply === 3 ? phaseKey(x.l, x.r.three) : undefined,
    st: x.r.status
  });
  uzos.forEach(u => {
    devs.push({ kind: 'uzo', mod: u.four ? 4 : 2, label: u.In + 'А', sub: u.ma + 'мА', ma: u.ma, title: 'УЗО ' + u.In + ' А ' + u.ma + ' мА: ' + u.zone, zone: u.zone });
    u.groups.forEach(i => devs.push(groupDev(rows[i], i)));
  });
  rows.forEach((x, idx) => {
    if (x.r.empty || !x.r.In || x.r.uzo !== null) return;
    devs.push(groupDev(x, idx));
  });
  const modSum = devs.reduce((s, d) => s + d.mod, 0);
  const reserve = Math.ceil(modSum * 0.2);
  let size = SIZES[SIZES.length - 1];
  let placed: number | null = null;
  let fits = false;
  for (const sz of SIZES) {
    const cells = pack(devs, ROWLEN[sz]);
    if (cells + reserve <= sz) {
      size = sz;
      placed = cells;
      fits = true;
      break;
    }
  }
  if (placed === null) placed = pack(devs, ROWLEN[size]);
  let imb = 0;
  if (phases) {
    const v = [phases.L1, phases.L2, phases.L3];
    const mx = Math.max(...v);
    const mn = Math.min(...v);
    imb = mx > 0 ? (mx - mn) / mx * 100 : 0;
  }
  const issues = issuesOf(rows);
  const hint3 = !c.sub && c.supply === 1 && P > SINGLE_INPUT_KW * 1000;
  const boxes = rows.filter(x => !x.r.empty && (x.l.byPlan ? x.l.byPlan.box : x.l.apps.some(a => appW(a) > 0 && appBr(a) > 0))).length;
  return { c, rows, sumInst, P, Itot, ...(prio.on ? { prio: { p: prio.p, s: prio.s } } : {}), phases, imb, inIn, inS, devs, modSum, size, placed, fits, issues, inStep, hint3, uzos, boxes, ...(weakStarted(weak) ? { weak: weakCalc(weak) } : {}), ...(floor.length ? { floor } : {}), ...(house ? { house } : {}) };
}

export const needMods = (a: Pick<Calc, 'placed' | 'modSum'>): number => a.placed + Math.ceil(a.modSum * 0.2);

export const shieldCount = (a: Pick<Calc, 'placed' | 'modSum' | 'fits' | 'size'>): number => (a.fits ? 1 : Math.ceil(needMods(a) / a.size));

export function newMods(a: Pick<Calc, 'c' | 'devs' | 'rows'>): number {
  const own = new Set(a.rows.filter(x => has(x.l, 'dev')).map(x => x.l.id));
  return a.devs.reduce((s, d) => s + ((d.kind === 'in' && a.c.haveIn) || (d.lid !== undefined && own.has(d.lid)) ? 0 : d.mod), 0);
}

export const PRIO_MOD = 2;
const CONTACTOR_IN = [16, 20, 25, 32, 40, 63, 80, 100];

export function contactorIn(In: number): number {
  return CONTACTOR_IN.find(x => x >= In) ?? CONTACTOR_IN[CONTACTOR_IN.length - 1];
}

export function prioPlan(rows: Row[]): { on: boolean; p: number[]; s: number[]; pd: number; I: number; ph: { L1: number; L2: number; L3: number } } {
  const p: number[] = [];
  const s: number[] = [];
  rows.forEach((x, i) => {
    if (x.r.empty || !x.r.In) return;
    if (x.l.prio === 'p') p.push(i);
    else if (x.l.prio === 's') s.push(i);
  });
  const ph = { L1: 0, L2: 0, L3: 0 };
  if (!p.length || !s.length) return { on: false, p, s, pd: 0, I: 0, ph };
  const sum = (ids: number[], f: (r: LineResult) => number) => ids.reduce((acc, i) => acc + f(rows[i].r), 0);
  const onPh = (ids: number[], k: 'L1' | 'L2' | 'L3') => ids.reduce((acc, i) => {
    const x = rows[i];
    const key = x.l.phase === 'L2' || x.l.phase === 'L3' ? x.l.phase : 'L1';
    return acc + (x.r.three || key === k ? x.r.I : 0);
  }, 0);
  (['L1', 'L2', 'L3'] as const).forEach(k => { ph[k] = Math.min(onPh(p, k), onPh(s, k)); });
  return { on: true, p, s, pd: Math.min(sum(p, r => r.pd), sum(s, r => r.pd)), I: Math.min(sum(p, r => r.I), sum(s, r => r.I)), ph };
}

export function phaseNew(lines: Line[], cfg: Cfg, ids: readonly string[]): Line[] {
  if (cfgN(cfg).supply !== 3) return lines;
  return [...ids].reduce((all, id) => {
    const own = all.find(l => l.id === id);
    if (!own) return all;
    const a = calcAll(all, cfg);
    const panel = own.board ? a.subs?.find(x => x.l.id === own.board)?.a : a;
    const row = panel?.rows.find(x => x.l.id === id);
    if (!panel || !row || row.r.three || panel.c.supply !== 3) return all;
    const load = (['L1', 'L2', 'L3'] as const).map(phase => {
      const on = panel.rows.filter(x => x.l.id !== id && !x.r.three && phaseKey(x.l, false) === phase);
      return { phase, I: on.reduce((s, x) => s + x.r.I, 0), n: on.length };
    });
    const { phase } = load.reduce((m, x) => (x.I < m.I || (x.I === m.I && x.n < m.n) ? x : m));
    return all.map(l => (l.id === id ? { ...l, phase } : l));
  }, lines);
}

export function balanceLines(lines: Line[], cfg: Cfg): Line[] {
  if (!hasBoards(lines)) return balancePanel(lines, cfg);
  const main = calcAll(lines, cfg).rows;
  const next = new Map(balancePanel(main.map(x => x.l), cfg, new Map(main.map(x => [x.l.id, x.r.I]))).map(l => [l.id, l]));
  main.filter(x => x.l.feed && feedThree(x.l, cfg)).forEach(x => balancePanel(boardLines(lines, x.l.id), cfg).forEach(l => next.set(l.id, l)));
  return lines.map(l => next.get(l.id) ?? l);
}

type Phase1 = 'L1' | 'L2' | 'L3';
const spread = (x: Record<string, number>): number => Math.max(...Object.values(x)) - Math.min(...Object.values(x));

function balancePanel(lines: Line[], cfg: Cfg, amps?: Map<string, number>): Line[] {
  const c = cfgN(cfg);
  const items = lines.map(l => ({ l, r: calcLine(l, c) })).filter(x => !x.r.three).map(({ l, r }) => ({ l, I: amps?.get(l.id) ?? r.I }));
  items.sort((a, b) => b.I - a.I);
  const load: Record<string, number> = { L1: 0, L2: 0, L3: 0 };
  const next = new Map<string, Phase>();
  items.forEach(x => {
    const p = Object.keys(load).sort((a, b) => load[a] - load[b])[0] as Phase;
    next.set(x.l.id, p);
    load[p] += x.I;
  });
  const was = { L1: 0, L2: 0, L3: 0 };
  lines.forEach(l => {
    const x = items.find(q => q.l.id === l.id);
    if (x) was[phaseKey(l, false) as Phase1] += x.I;
  });
  if (spread(load) >= spread(was) - 1e-9) return lines;
  return lines.map(l => (next.has(l.id) ? { ...l, phase: next.get(l.id) as Phase } : l));
}
