import type { LineResult } from './types';
import { fmt } from './format';

export const MEAS_FIELDS = ['zs', 'ins', 'leak', 'rcd'] as const;
export type MeasField = (typeof MEAS_FIELDS)[number];

export function measLimit(r: LineResult, f: MeasField): string {
  if (f === 'zs') return 'до ' + fmt(230 / r.ikNeed, 2);
  if (f === 'ins') return 'от 0,5';
  if (f === 'leak') return r.leakLim > 0 ? 'до ' + fmt(r.leakLim, 1) : '';
  return 'до ' + fmt(r.rcdLim, 0);
}

export function measFit(r: LineResult, f: MeasField): boolean | null {
  if (f === 'zs') return r.zsMeas === null ? null : r.ik >= r.ikNeed;
  if (f === 'ins') return r.insMeas === null ? null : r.insMeas >= 0.5;
  if (f === 'leak') return r.leakMeas === null || !(r.leakLim > 0) ? null : r.leakMeas <= r.leakLim;
  return r.rcdMeas === null ? null : r.rcdMeas <= r.rcdLim;
}
