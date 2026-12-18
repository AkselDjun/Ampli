import type { Project } from './types';

export const AUTO_GAP = 3600 * 1000;
export const AUTO_KEEP = 7;
const PREFIX = 'ampli-autobackup-';
const FILE_RX = /^ampli-autobackup-\d{4}-\d{2}-\d{2}\.json$/;

const pad = (n: number): string => String(n).padStart(2, '0');

export function autoDay(now: number): string {
  const d = new Date(now);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

export const autoFileName = (day: string): string => PREFIX + day + '.json';

export const isAutoFile = (name: string): boolean => FILE_RX.test(name);

export function autoDue(list: Project[], last: number, now: number): boolean {
  const own = list.filter(p => !p.sample);
  if (!own.length) return false;
  if (!last) return true;
  return now - last >= AUTO_GAP && own.some(p => p.updated > last);
}

export function autoPrune(days: string[], keep = AUTO_KEEP): string[] {
  return [...days].sort().reverse().slice(keep);
}
