import type { Line, LineType } from './types';
import { mkLine } from './templates';
import { pn } from './format';

export const GEN_NAME = 'Розетки общего пользования';
export const GEN_SOCKETS = 6;
export const GEN_SOCKET_W = 300;
export const GEN_LEN = 15;

export type AddKind = LineType | 'general';

export function generalSockets(zone?: string): Line {
  const room = (zone ?? '').trim().slice(0, 60);
  return { ...mkLine(GEN_NAME, 'socket', GEN_LEN, []), sockets: GEN_SOCKETS, perSocket: GEN_SOCKET_W, ...(room ? { zone: room } : {}) };
}

export const hasSocketLoad = (lines: Line[]): boolean =>
  lines.some(l => l.type === 'socket' && pn(l.sockets, 0) > 0 && pn(l.perSocket, 0) > 0);
