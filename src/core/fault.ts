import type { Calc, Row } from './types';
import { loopOhm } from './calc';
import { fmt, groupNo, plural } from './format';
import { TRIP_LO, TRIP_MULT } from './norms';
import { deadSet, outage, upstream } from './panelrel';

export type FaultKind = 'ln' | 'pe';
export type TripState = 'trip' | 'maybe' | 'hold' | 'none';
export type FaultVerdict = 'sel' | 'rcd' | 'maybe' | 'none' | 'slow';

export interface FaultLink {
  i: number;
  role: 'in' | 'uzo' | 'group';
  label: string;
  state: TripState;
  why: string;
}

export interface FaultCase {
  lid: string;
  row: number;
  len: number;
  at: number;
  kind: FaultKind;
  ik: number;
  chain: FaultLink[];
  trips: number[];
  maybe: number[];
  verdict: FaultVerdict;
  safeFrom: number | null;
  cut: boolean;
  lost: { groups: number[]; zones: string[] };
}

export const breakerState = (curve: string, In: number, ik: number): TripState => {
  const lo = (TRIP_LO[curve] ?? TRIP_LO.C) * In;
  const hi = (TRIP_MULT[curve] ?? TRIP_MULT.C) * In;
  return ik >= hi ? 'trip' : (ik >= lo ? 'maybe' : 'hold');
};

const zone = (curve: string, In: number): string => fmt((TRIP_LO[curve] ?? TRIP_LO.C) * In, 0) + '–' + fmt((TRIP_MULT[curve] ?? TRIP_MULT.C) * In, 0) + ' А';

export const faultLines = (a: Calc): Row[] => a.rows.filter(x => !x.r.empty && x.r.In && a.devs.some(d => d.lid === x.l.id));

function loopAt(a: Calc, x: Row, at: number): number {
  const len = x.r.len;
  const net = a.c.zs;
  if (at <= 0 || len <= 0) return net;
  const end = x.r.zsMeas !== null && x.r.zsMeas > 0 ? x.r.zsMeas : net + loopOhm(x.r.S ?? 1.5, len);
  return net + Math.max(0, end - net) * Math.min(1, at / len);
}

function safeFrom(a: Calc, x: Row, curve: string, In: number): number | null {
  const need = 230 / ((TRIP_LO[curve] ?? TRIP_LO.C) * In);
  const net = a.c.zs;
  if (net >= need) return 0;
  const len = x.r.len;
  if (len <= 0) return null;
  const end = loopAt(a, x, len);
  if (end <= need) return null;
  return (need - net) / (end - net) * len;
}

export function faultCase(a: Calc, lid: string, at: number, kind: FaultKind): FaultCase | null {
  const row = a.rows.findIndex(x => x.l.id === lid);
  const x = a.rows[row];
  const gi = a.devs.findIndex(d => d.lid === lid);
  if (!x || gi < 0 || !x.r.In) return null;
  const lids = a.rows.map(y => y.l.id);
  const len = Math.max(0, x.r.len);
  const pos = Math.min(Math.max(0, at), len);
  const ik = 230 / loopAt(a, x, pos);
  const g = a.devs[gi];
  const chain: FaultLink[] = [];
  const ups = upstream(a.devs, gi, lids);
  const ii = ups.find(j => a.devs[j].kind === 'in');
  let inSafe: number | null = null;
  if (ii !== undefined && a.inIn) {
    const curve = a.devs[ii].label.charAt(0);
    const st = breakerState(curve, a.inIn, ik);
    inSafe = safeFrom(a, x, curve, a.inIn);
    chain.push({
      i: ii, role: 'in', label: a.devs[ii].label, state: st,
      why: st === 'trip' ? 'Ток КЗ больше ' + fmt(TRIP_MULT[curve] * a.inIn, 0) + ' А: вводной отключится мгновенно вместе с группой'
        : (st === 'maybe' ? 'Ток КЗ в зоне мгновенного расцепления ' + zone(curve, a.inIn) + ': вводной может отключиться'
          : 'Ток КЗ меньше ' + fmt(TRIP_LO[curve] * a.inIn, 0) + ' А: вводной не успеет отключиться')
    });
  }
  const ui = ups.find(j => a.devs[j].kind === 'uzo');
  if (ui !== undefined) {
    const u = a.devs[ui];
    chain.push({
      i: ui, role: 'uzo', label: u.zone ?? u.label, state: kind === 'pe' ? 'trip' : 'none',
      why: kind === 'pe' ? 'Ток уходит в PE мимо УЗО: утечка ' + fmt(ik, 0) + ' А намного больше ' + (u.ma ?? 30) + ' мА, УЗО отключит всё помещение'
        : 'Ток КЗ уходит по фазе и возвращается по нулю через УЗО: утечки нет, УЗО не реагирует'
    });
  }
  const gs = breakerState(x.r.curve, x.r.In, ik);
  const rcbo = g.kind === 'rcd';
  const gst: TripState = rcbo && kind === 'pe' ? 'trip' : gs;
  chain.push({
    i: gi, role: 'group', label: g.label, state: gst,
    why: rcbo && kind === 'pe' ? 'Дифавтомат отключит утечку на корпус сам'
      : (gs === 'trip' ? 'Ток КЗ больше ' + fmt(TRIP_MULT[x.r.curve] * x.r.In, 0) + ' А: автомат отключится мгновенно'
        : (gs === 'maybe' ? 'Ток КЗ в зоне ' + zone(x.r.curve, x.r.In) + ': мгновенное отключение не гарантировано'
          : 'Ток КЗ меньше ' + fmt(TRIP_LO[x.r.curve] * x.r.In, 0) + ' А: отключит только тепловой расцепитель, с задержкой'))
  });
  const trips = chain.filter(l => l.state === 'trip').map(l => l.i);
  const maybe = chain.filter(l => l.state === 'maybe').map(l => l.i);
  const off = new Set(trips);
  if (!trips.length) off.add(gi);
  const lost = outage(a.devs, deadSet(a.devs, off, lids), a.rows);
  const inSt = chain.find(l => l.role === 'in')?.state;
  const uSt = chain.find(l => l.role === 'uzo')?.state;
  const verdict: FaultVerdict = inSt === 'trip' ? 'none'
    : (gst !== 'trip' ? 'slow'
      : (inSt === 'maybe' ? 'maybe' : (uSt === 'trip' ? 'rcd' : 'sel')));
  return { lid, row, len, at: pos, kind, ik, chain, trips, maybe, verdict, safeFrom: inSafe, cut: !(x.r.zsMeas !== null && x.r.zsMeas > 0) && breakerState(x.r.curve, x.r.In, 230 / a.c.zs) === 'trip', lost };
}

export function faultText(f: FaultCase): string {
  const no = groupNo(f.row);
  const g = f.chain[f.chain.length - 1];
  const input = f.chain.find(l => l.role === 'in');
  const n = f.lost.groups.length;
  const where = f.at <= 0 ? 'у щитка' : 'в ' + fmt(f.at, f.at < 10 ? 1 : 0) + ' м от щитка';
  const head = 'КЗ ' + where + ': ток ' + fmt(f.ik, 0) + ' А. ';
  const far = f.safeFrom !== null && f.safeFrom > 0 && f.safeFrom < f.len ? ' Дальше ' + fmt(Math.ceil(f.safeFrom), 0) + ' м от щитка отключится только группа.' : '';
  if (f.verdict === 'none') return head + 'Селективности нет: вместе с ' + no + ' ' + g.label + ' отключится вводной ' + (input?.label ?? '') + ', весь щиток без питания (' + n + ' ' + plural(n, ['группа', 'группы', 'групп']) + ').' + far;
  if (f.verdict === 'slow') return head + 'Автомат ' + no + ' ' + g.label + ' не отключит КЗ мгновенно: ' + g.why.charAt(0).toLowerCase() + g.why.slice(1) + '. ' + (f.cut ? 'Сократите линию или возьмите меньший номинал.' : 'Проверьте контакты и соединения линии и ввода, ' + (g.label.startsWith('B') ? '' : 'возьмите автомат с кривой B или ') + (g.label.startsWith('B') ? 'возьмите ' : '') + 'меньший номинал.');
  const names = [...f.chain].reverse().filter(l => l.state === 'trip').map(l => (l.role === 'group' ? no + ' ' + l.label : 'УЗО «' + (l.label) + '»'));
  const uzo = f.chain.some(l => l.role === 'uzo' && l.state === 'trip');
  const pre = f.verdict === 'maybe' ? 'Селективность под вопросом: ' : 'Селективно: ';
  const body = 'отключится ' + (uzo ? names.join(' и ') + ', без питания ' + n + ' ' + plural(n, ['группа', 'группы', 'групп']) + ' (' + f.lost.zones.join(', ') + ')' : 'только ' + names.join(' и '));
  const tail = f.verdict === 'maybe' ? '. Вводной ' + (input?.label ?? '') + ' может отключиться тоже.' + far
    : (input ? '. Вводной ' + input.label + (uzo ? ' останется включён.' : ' и остальные группы останутся под напряжением.') : '.');
  return head + pre + body + tail;
}
