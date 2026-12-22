import type { Appliance, LineType } from './types';
import { fmt, fs } from './format';

export const SOCKET_AMPS = 16;
export const SOCKET_MAX_S = 2.5;
export const BREAKER_MAX_S = 25;

export function plugNote(apps: readonly Appliance[], amps: (a: Appliance) => number): string {
  const over = apps.filter(a => amps(a) > SOCKET_AMPS).map(a => '«' + a.name.trim() + '» ' + fmt(amps(a), 1) + ' А').join(', ');
  return over && 'Обычная розетка рассчитана на 16 А, а прибор берёт больше: ' + over + '. Сделайте для него отдельную силовую группу.';
}

export function terminalTip(type: LineType, S: number): string {
  const [what, max] = type === 'socket' ? ['розетки на 16 А', SOCKET_MAX_S] : ['автомата', BREAKER_MAX_S];
  return S > max ? 'Клеммы ' + what + ' обычно принимают жилу до ' + fs(max) + ' мм², а кабель ' + fs(S) + ' мм². Проверьте паспорт, сократите линию или разделите группу.' : '';
}
