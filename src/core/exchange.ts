import type { Project } from './types';
import { plural } from './format';

const DAY = 24 * 3600 * 1000;
const WEEK = 7 * DAY;

export interface DataStats {
  projects: number;
  photos: number;
  changed: number;
  days: number | null;
  due: boolean;
}

export function dataStats(list: Project[], last: number, now: number): DataStats {
  const own = list.filter(p => !p.sample);
  const photos = own.reduce((n, p) => n + (p.photos?.length ?? 0), 0);
  const changed = last ? own.filter(p => p.updated > last).length : own.length;
  const days = last ? Math.max(0, Math.floor((now - last) / DAY)) : null;
  const due = own.length > 0 && (!last || (now - last >= WEEK && changed > 0));
  return { projects: own.length, photos, changed, days, due };
}

export function backupWhen(days: number | null): string {
  if (days === null) return 'ещё не сохранялась';
  if (days === 0) return 'сегодня';
  if (days === 1) return 'вчера';
  return days + ' ' + plural(days, ['день', 'дня', 'дней']) + ' назад';
}
