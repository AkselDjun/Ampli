import type { Calc } from './types';
import { LEAK_FRACTION } from './norms';

export interface ProtoRow {
  no: string;
  name: string;
  prot: string;
  zs: number | null;
  ik: number | null;
  need: number;
  leak: number | null;
  leakLim: number;
  ins: number | null;
  rcdT: number | null;
  rcdLim: number;
  verdict: 'ok' | 'bad' | 'none';
}

export function protocolRows(a: Calc): ProtoRow[] {
  const out: ProtoRow[] = [];
  a.rows.forEach((x, i) => {
    const r = x.r;
    if (r.empty || !r.In) return;
    const measured = r.zsMeas !== null || r.insMeas !== null || r.leakMeas !== null || r.rcdMeas !== null;
    const bad =
      (r.zsMeas !== null && r.ik < r.ikNeed) ||
      (r.leakMeas !== null && r.leakMeas > r.leakLim) ||
      (r.insMeas !== null && r.insMeas < 0.5) ||
      (r.rcdMeas !== null && r.rcdMeas > r.rcdLim);
    out.push({
      no: 'Г' + (i + 1),
      name: x.l.name || 'Без названия',
      prot: r.curve + r.In + (r.rcd ? ' · ' + r.ma + ' мА' : ''),
      zs: r.zsMeas,
      ik: r.zsMeas !== null ? r.ik : null,
      need: r.ikNeed,
      leak: r.leakMeas,
      leakLim: r.leakLim,
      ins: r.insMeas,
      rcdT: r.rcdMeas,
      rcdLim: r.rcdLim,
      verdict: !measured ? 'none' : (bad ? 'bad' : 'ok')
    });
  });
  return out;
}

export interface ProtoLeak {
  zone: string;
  ma: number;
  sum: number;
  lim: number;
  n: number;
  of: number;
  ok: boolean;
}

export function protocolLeaks(a: Calc): ProtoLeak[] {
  return a.uzos.flatMap(u => {
    const got = u.groups.map(i => a.rows[i].r.leakMeas).filter(v => v !== null);
    if (got.length < 2) return [];
    const sum = got.reduce((s, v) => s + v, 0);
    const lim = u.ma * LEAK_FRACTION;
    return [{ zone: u.zone, ma: u.ma, sum, lim, n: got.length, of: u.groups.length, ok: sum <= lim }];
  });
}

export const hasMeasurements = (a: Calc): boolean => protocolRows(a).some(r => r.verdict !== 'none');

export const VERDICT = { ok: 'Соответствует', bad: 'Не соответствует', none: 'Не измерено' } as const;
