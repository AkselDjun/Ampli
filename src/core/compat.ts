import type { Appliance, Device, LineResult, LineType } from './types';
import { fmt, fs } from './format';

export const SOCKET_AMPS = 16;
export const SOCKET_MAX_S = 2.5;
export const BREAKER_MAX_S = 25;
export const BIG_BREAKER_MAX_S = 35;
export const BIG_BREAKER_FROM = 63;
export const BUS_MAX_S = 16;
export const BIG_BUS_MAX_S = 25;
export const COMB_AMPS = [63, 100] as const;

export const withN = (d: Pick<Device, 'kind' | 'mod'>): boolean => d.kind === 'mcb' && d.mod % 2 === 0;
export const breakerN = (r: Pick<LineResult, 'rcbo' | 'mod'>): boolean => !r.rcbo && r.mod % 2 === 0;

export const breakerMaxS = (In: number): number => (In > BIG_BREAKER_FROM ? BIG_BREAKER_MAX_S : BREAKER_MAX_S);

export const combAmps = (need: number): number => COMB_AMPS.find(x => x >= need) ?? COMB_AMPS[COMB_AMPS.length - 1];

export function plugNote(type: LineType, apps: readonly Appliance[], amps: (a: Appliance) => number): string | null {
  if (type !== 'socket') return null;
  const over = apps.map(a => ({ a, I: amps(a) })).filter(x => x.I > SOCKET_AMPS);
  if (!over.length) return null;
  const list = over.map(({ a, I }) => '«' + (a.name.trim() || 'прибор') + '» ' + fmt(I, 1) + ' А').join(', ');
  return 'Обычная розетка рассчитана на ' + SOCKET_AMPS + ' А, а прибор берёт больше: ' + list + '. Сделайте для него отдельную силовую группу с розеткой на нужный ток или подключите без вилки.';
}

export function terminalTip(type: LineType, S: number, In: number): string | null {
  if (S > breakerMaxS(In)) return 'Клеммы модульного автомата до ' + BIG_BREAKER_FROM + ' А обычно принимают жилу до ' + BREAKER_MAX_S + ' мм², а кабель ' + fs(S) + ' мм². Проверьте паспорт аппарата или перейдите на меньшее сечение через проходную клемму.';
  if (type === 'socket' && S > SOCKET_MAX_S) return 'Клеммы розетки на 16 А рассчитаны на жилу до 2×2,5 мм², а кабель ' + fs(S) + ' мм². Проверьте паспорт розеток, сократите линию или разделите группу.';
  return null;
}

export function busNote(S: number): string | null {
  if (S <= BUS_MAX_S) return null;
  if (S <= BIG_BUS_MAX_S) return 'Жила ' + fs(S) + ' мм² не войдёт в обычную шину 6×9 мм (до ' + BUS_MAX_S + ' мм²): для N и PE возьмите шину 8×12 мм.';
  return 'Жила ' + fs(S) + ' мм² не войдёт ни в шину 6×9 мм, ни в шину 8×12 мм (до ' + BIG_BUS_MAX_S + ' мм²): для N и PE возьмите распределительный блок.';
}
