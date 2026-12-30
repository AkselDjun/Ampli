import type { Project } from './types';
import type { IcsEvent } from './ics';
import type { Repeat, Visit, VisitKind } from './visits';
import { localDay, ruDate } from './acts';
import { dayOf, icsFile } from './ics';
import { isArchived } from './projlist';
import { recheckEvent } from './recheck';
import { STAGES, stageOf } from './stage';

export type { Repeat, Visit, VisitKind } from './visits';

export const VISIT_LABEL: Record<VisitKind, string> = { measure: 'Замер', buy: 'Закупка', rough: 'Черновые работы', panel: 'Сборка щитка', handover: 'Сдача', own: 'Своё напоминание' };

export const REPEAT_LABEL: Record<Repeat, string> = { week: 'Каждую неделю', month: 'Каждый месяц', quarter: 'Каждые 3 месяца', year: 'Каждый год' };

export interface Slot {
  key: string;
  project: Project;
  src: 'visit' | 'recheck' | 'pay';
  title: string;
  day: string;
  time?: string;
  note?: string;
  done?: true;
  visit?: Visit;
  clash?: string;
  place?: string;
}

export interface Schedule {
  late: Slot[];
  today: Slot[];
  week: Slot[];
  later: Slot[];
  n: number;
}

const DAY = 86_400_000;
const WEEK = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

export const visitTitle = (v: Pick<Visit, 'kind' | 'name'>): string => (v.kind === 'own' && v.name) || VISIT_LABEL[v.kind];

export const projName = (p: Pick<Project, 'name'>): string => p.name || 'Без названия';

const bySlot = (a: Slot, b: Slot): number => a.day.localeCompare(b.day) || (a.time ?? '').localeCompare(b.time ?? '') || projName(a.project).localeCompare(projName(b.project), 'ru');

const pad = (n: number): string => String(n).padStart(2, '0');
const partsOf = (iso: string): [number, number, number] => [Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))];
const lastDay = (y: number, m: number): number => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

export function nextDay(day: string, repeat: Repeat, today: string, dom?: number): string {
  const from = day > today ? day : today;
  if (repeat === 'week') {
    const start = dayOf(day);
    const k = Math.floor((dayOf(from) - start) / (7 * DAY)) + 1;
    return new Date(start + k * 7 * DAY).toISOString().slice(0, 10);
  }
  const [y, m, d] = partsOf(day);
  const step = { month: 1, quarter: 3, year: 12 }[repeat];
  for (let k = step; ; k += step) {
    const yy = y + Math.floor((m + k) / 12);
    const mm = (m + k) % 12;
    const next = yy + '-' + pad(mm + 1) + '-' + pad(Math.min(dom ?? d, lastDay(yy, mm)));
    if (next > from) return next;
  }
}

export function doneVisit(v: Visit, now: number): Visit {
  if (!v.repeat) return { ...v, done: true };
  const dom = v.dom ?? partsOf(v.day)[2];
  return { ...v, day: nextDay(v.day, v.repeat, localDay(now), dom), ...(v.repeat !== 'week' && dom > 28 ? { dom } : {}) };
}

export const placeOf = (p: Project, v: Pick<Visit, 'zone' | 'line'>): string => {
  if (!v.line) return v.zone ?? '';
  const l = p.part?.lines.find(x => x.id === v.line) ?? p.lines.find(x => x.id === v.line);
  return l ? l.name.trim() || 'Без названия' : '';
};

const rule = (v: Visit): string => {
  if (!v.repeat) return '';
  if (v.repeat === 'week') return 'FREQ=WEEKLY';
  const [, m, d] = partsOf(v.day);
  const dom = v.dom ?? d;
  const base = { month: 'FREQ=MONTHLY', quarter: 'FREQ=MONTHLY;INTERVAL=3', year: 'FREQ=YEARLY' }[v.repeat];
  if (dom < 29) return base;
  return base + (v.repeat === 'year' ? ';BYMONTH=' + (m + 1) : '') + ';BYMONTHDAY=' + [28, 29, 30, 31].filter(x => x <= dom).join(',') + ';BYSETPOS=-1';
};

export function slotsOf(p: Project): Slot[] {
  const out: Slot[] = (p.visits ?? []).map(v => ({
    key: p.id + ':' + v.id, project: p, src: 'visit' as const, title: visitTitle(v), day: v.day, visit: v,
    ...(v.time ? { time: v.time } : {}), ...(v.note ? { note: v.note } : {}), ...(v.done ? { done: v.done } : {}), ...(placeOf(p, v) ? { place: placeOf(p, v) } : {})
  }));
  p.pay?.plan.forEach((x, i) => {
    if (x.due && x.fix === undefined) out.push({ key: p.id + ':pay-' + x.id, project: p, src: 'pay', title: 'Оплата: ' + (x.name.trim() || 'Часть ' + (i + 1)), day: x.due });
  });
  const again = recheckEvent(p);
  if (again) out.push({ key: p.id + ':recheck', project: p, src: 'recheck', title: 'Повторная проверка', day: again.day });
  return out.sort(bySlot);
}

export function schedule(list: readonly Project[], now: number): Schedule {
  const slots = list.filter(p => !p.sample && !isArchived(p))
    .flatMap(p => slotsOf(p).filter(x => !x.done && (x.src === 'recheck' || stageOf(p) < STAGES.length - 1)))
    .sort(bySlot);
  const out: Schedule = { late: [], today: [], week: [], later: [], n: slots.length };
  const today = dayOf(localDay(now));
  for (const x of slots) {
    const other = x.time ? slots.find(y => y.project.id !== x.project.id && y.day === x.day && y.time === x.time) : undefined;
    const left = (dayOf(x.day) - today) / DAY;
    out[left < 0 ? 'late' : left === 0 ? 'today' : left <= 7 ? 'week' : 'later'].push(other ? { ...x, clash: projName(other.project) } : x);
  }
  return out;
}

export const allSlots = (s: Schedule): Slot[] => [...s.late, ...s.today, ...s.week, ...s.later];

export function dayWord(iso: string, now: number): string {
  const left = (dayOf(iso) - dayOf(localDay(now))) / DAY;
  if (left === 0) return 'Сегодня';
  if (left === 1) return 'Завтра';
  if (left === -1) return 'Вчера';
  return WEEK[new Date(dayOf(iso)).getUTCDay()] + ', ' + ruDate(iso);
}

const eventOf = (x: Slot): IcsEvent => {
  const own = x.src === 'recheck' ? recheckEvent(x.project) : null;
  if (own) return own;
  const where = x.project.address || x.project.name || '';
  return {
    uid: x.key.replace(':', '-'),
    day: x.day,
    ...(x.time ? { time: x.time } : {}),
    ...(x.visit?.repeat ? { rule: rule(x.visit) } : {}),
    title: x.title + (x.place ? ', ' + x.place : '') + (where ? ': ' + where : ''),
    where,
    ...(x.note ? { note: x.note } : {}),
    alarm: x.time ? '-PT1H' : '-PT15H',
    alarmText: x.title
  };
};

export const pickedIcs = (slots: readonly Slot[], now: number): string => icsFile(slots.filter(x => !x.done).map(eventOf), now);
