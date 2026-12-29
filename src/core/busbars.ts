import type { Device, LineResult } from './types';
import { fs } from './format';

export const BUS_MAX_S = 16;
export const BIG_BUS_MAX_S = 25;
export const COMB_AMPS = [63, 100] as const;

export const withN = (d: Pick<Device, 'kind' | 'mod'>): boolean => d.kind === 'mcb' && d.mod % 2 === 0;
export const combKey = (d: Pick<Device, 'kind' | 'mod' | 'ph'>): string | null => (withN(d) ? null : d.kind === 'rcd' ? 'rcd' + d.mod + (d.ph ?? '') : d.kind);
export const breakerN = (r: Pick<LineResult, 'rcbo' | 'mod'>): boolean => !r.rcbo && r.mod % 2 === 0;

export const combAmps = (need: number): number => COMB_AMPS.find(x => x >= need) ?? COMB_AMPS[COMB_AMPS.length - 1];

export function busNote(S: number): string | null {
  if (S <= BUS_MAX_S) return null;
  if (S <= BIG_BUS_MAX_S) return 'Жила ' + fs(S) + ' мм² не войдёт в обычную шину 6×9 мм (до ' + BUS_MAX_S + ' мм²): для N и PE возьмите шину 8×12 мм.';
  return 'Жила ' + fs(S) + ' мм² не войдёт ни в шину 6×9 мм, ни в шину 8×12 мм (до ' + BIG_BUS_MAX_S + ' мм²): для N и PE возьмите распределительный блок.';
}
