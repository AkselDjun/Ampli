import type { Project } from './types';
import { SENT_STAGE, stageOf } from './stage';
import { orderOkAt } from './cabinet';
import { dfmt, plural } from './format';
import { whereAt, hello } from './message';

export const NUDGE_FIRST_DAYS = 3;
export const NUDGE_NEXT_DAYS = 7;

const DAY = 86_400_000;

export interface WaitInfo {
  days: number;
  due: boolean;
  nudged?: number;
}

const dayStart = (t: number): number => {
  const d = new Date(t);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
};

const daysSince = (t: number, now: number): number => Math.max(0, Math.round((dayStart(now) - dayStart(t)) / DAY));

const agreed = (p: Project, sent: number): boolean => {
  if (p.deal && p.deal.at >= sent) return true;
  const last = p.orders?.[p.orders.length - 1];
  const ok = last && orderOkAt(last);
  return !!ok && (ok >= sent || last.at === sent);
};

export function waitInfo(p: Project, now: number): WaitInfo | null {
  const at = p.sent?.at ?? 0;
  if ((p.sample && !p.demo) || p.archived || stageOf(p) !== SENT_STAGE || at <= 0 || agreed(p, at)) return null;
  const days = daysSince(at, now);
  if (!p.nudged || p.nudged < at) return { days, due: days >= NUDGE_FIRST_DAYS };
  const nudged = daysSince(p.nudged, now);
  return { days, due: nudged >= NUDGE_NEXT_DAYS, nudged };
}

const inDays = (n: number): string => n + ' ' + plural(n, ['день', 'дня', 'дней']);

export function waitLabel(w: WaitInfo): string {
  if (!w.days) return 'Ждём ответа заказчика';
  const again = w.nudged === undefined ? '' : ', напомнили ' + (w.nudged ? inDays(w.nudged) + ' назад' : 'сегодня');
  return 'Смета без ответа ' + inDays(w.days) + again;
}

export function nudgeText(p: Project, url?: string): string {
  return hello(p) + ' Напоминаю о смете на электромонтаж' + whereAt(p) + (p.sent?.at ? ' от ' + dfmt(p.sent.at) : '')
    + '. Если есть вопросы или нужно что-то изменить, напишите. '
    + (url ? 'Смета и согласование по ссылке: ' + url : 'Согласовать смету можно по ссылке из прошлого сообщения.')
    + (p.author.trim() ? ' ' + p.author.trim() : '');
}
