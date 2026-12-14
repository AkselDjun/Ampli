import type { Cfg } from './types';
import { IN_CABLE, MARGIN_MAX } from './norms';

export type DefProt = 'rcd' | 'rcbo';
export type DefMethod = 'wall' | 'open';
export type DefCable = keyof typeof IN_CABLE;

export interface ProjDefs {
  prot?: DefProt;
  method?: DefMethod;
  grpCable?: DefCable;
  inCable?: DefCable;
  margin?: number;
}

export type DefKey = keyof ProjDefs;

export const PROT_LABEL: Record<DefProt, string> = { rcd: 'УЗО на помещение + автоматы', rcbo: 'Дифавтомат на группу' };
export const METHOD_LABEL: Record<DefMethod, string> = { wall: 'Скрытая', open: 'Открытая' };

const isCable = (v: unknown): v is DefCable => typeof v === 'string' && Object.prototype.hasOwnProperty.call(IN_CABLE, v);

export function normDefs(o: unknown): ProjDefs {
  if (!o || typeof o !== 'object') return {};
  const x = o as Record<string, unknown>;
  const out: ProjDefs = {};
  if (x.prot === 'rcd' || x.prot === 'rcbo') out.prot = x.prot;
  if (x.method === 'wall' || x.method === 'open') out.method = x.method;
  if (isCable(x.grpCable)) out.grpCable = x.grpCable;
  if (isCable(x.inCable)) out.inCable = x.inCable;
  const m = typeof x.margin === 'number' || typeof x.margin === 'string' ? Number(String(x.margin).replace(',', '.')) : NaN;
  if (Number.isFinite(m)) out.margin = Math.round(Math.min(MARGIN_MAX, Math.max(1, m)) * 100) / 100;
  return out;
}

export function applyDefs(c: Cfg, d: ProjDefs): Cfg {
  return { ...c, ...d };
}

export function defsSummary(d: ProjDefs): string {
  const parts = [
    d.prot ? (d.prot === 'rcbo' ? 'дифавтоматы' : 'УЗО на помещение') : '',
    d.grpCable ? IN_CABLE[d.grpCable] : '',
    d.method ? METHOD_LABEL[d.method].toLowerCase() : '',
    d.margin && d.margin > 1 ? 'запас ' + String(d.margin).replace('.', ',') : ''
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'как в шаблонах';
}
