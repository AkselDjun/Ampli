import type { Calc } from './types';
import { allCalcs, numbered } from './boards';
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
  numbered(a).forEach(({ x, doc }) => {
    const r = x.r;
    if (r.empty || !r.In) return;
    const measured = r.zsMeas !== null || r.insMeas !== null || r.leakMeas !== null || r.rcdMeas !== null;
    const bad =
      (r.zsMeas !== null && r.ik < r.ikNeed) ||
      (r.leakMeas !== null && r.leakLim > 0 && r.leakMeas > r.leakLim) ||
      (r.insMeas !== null && r.insMeas < 0.5) ||
      (r.rcdMeas !== null && r.rcdMeas > r.rcdLim);
    out.push({
      no: doc,
      name: x.l.name.trim() || 'Без названия',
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

const placeName = (sub: string, zone: string): string => {
  const [s, z] = [sub.trim(), zone.trim()];
  return !s || s.toLowerCase() === z.toLowerCase() ? z : z ? s + ', ' + z : s;
};

export function protocolLeaks(a: Calc): ProtoLeak[] {
  return allCalcs(a).flatMap(q => q.uzos.flatMap(u => {
    const got = u.groups.map(i => q.rows[i].r.leakMeas).filter(v => v !== null);
    if (got.length < 2) return [];
    const sum = got.reduce((s, v) => s + v, 0);
    const lim = u.ma * LEAK_FRACTION;
    return [{ zone: placeName(q.c.sub?.name ?? '', u.zone), ma: u.ma, sum, lim, n: got.length, of: u.groups.length, ok: sum <= lim }];
  }));
}

export const hasMeasurements = (a: Calc): boolean => protocolRows(a).some(r => r.verdict !== 'none');

export const VERDICT = { ok: 'Соответствует', bad: 'Не соответствует', none: 'Не измерено' } as const;
