import type { Notice, NoticeType } from './notices';
import { NOTICE_TYPES, canMute } from './notices';
import { localDay } from './acts';
import { isTime } from './visits';

export interface Seen {
  at: number;
  read?: string[];
}

export interface Snooze {
  till: number;
  parts: string[];
}

export interface Quiet {
  on: boolean;
  from: string;
  to: string;
}

export interface Box {
  seen: Record<string, Seen>;
  snooze: Record<string, Snooze>;
  off: NoticeType[];
  quiet: Quiet;
  known?: string[];
  base: string[];
  pop: Record<string, number>;
}

export interface SnoozeOption {
  id: 'hour' | 'evening' | 'morning' | 'week';
  label: string;
  till: number;
}

export interface NoticeView {
  old: Notice[];
  crit: Notice[];
  today: Notice[];
  before: Notice[];
  later: Notice[];
  count: number;
}

export const QUIET: Quiet = { on: true, from: '21:00', to: '08:00' };
export const EMPTY_BOX: Box = { seen: {}, snooze: {}, off: [], quiet: QUIET, base: [], pop: {} };

const HOUR = 3_600_000;
const CRIT_MAX = 24 * HOUR;
const POP_LATE = 900_000;
const BACK_LATE = 1_800_000;
const FLOOD = 3;
const EVENING = 18;
const MORNING = 8;

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const pickEntries = <T>(v: unknown, f: (x: unknown) => T | undefined): Record<string, T> => Object.fromEntries(Object.entries(obj(v)).flatMap(([k, x]) => { const y = f(x); return y === undefined ? [] : [[k, y] as const]; }));
const without = <T>(o: Record<string, T>, key: string): Record<string, T> => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));

export function normBox(v: unknown): Box {
  const o = obj(v);
  const q = obj(o.quiet);
  return {
    seen: pickEntries(o.seen, x => { const s = obj(x); return isNum(s.at) ? { at: s.at, ...(Array.isArray(s.read) ? { read: strs(s.read) } : {}) } : undefined; }),
    snooze: pickEntries(o.snooze, x => { const s = obj(x); return isNum(s.till) ? { till: s.till, parts: strs(s.parts) } : undefined; }),
    off: NOTICE_TYPES.filter(t => canMute(t) && strs(o.off).includes(t)),
    quiet: { on: q.on !== false, from: isTime(q.from) ? q.from : QUIET.from, to: isTime(q.to) ? q.to : QUIET.to },
    ...(Array.isArray(o.known) ? { known: strs(o.known) } : {}),
    base: strs(o.base),
    pop: pickEntries(o.pop, x => (isNum(x) ? x : undefined))
  };
}

const typeOf = (key: string): string => key.split(':')[0];

const isWaiting = (b: Box, n: Notice, now: number): boolean => n.after !== undefined && now < n.after && !b.seen[n.key];

export const isUnread = (b: Box, n: Notice): boolean => {
  const read = b.seen[n.key]?.read;
  return !read || n.parts.some(x => !read.includes(x));
};

const isSnoozed = (b: Box, n: Notice, now: number): boolean => {
  const s = b.snooze[n.key];
  return !!s && s.till > now && !(n.level === 'crit' && n.parts.some(x => !s.parts.includes(x)));
};

const isSoon = (n: Notice, now: number): boolean => n.day !== undefined && n.day >= localDay(now);

export function syncBox(b: Box, list: readonly Notice[], projects: readonly string[], now: number): Box {
  const keys = new Set(list.map(n => n.key));
  const muted = (k: string): boolean => b.off.some(t => t === typeOf(k));
  const keep = <T>(o: Record<string, T>, f: (k: string, x: T) => boolean): Record<string, T> => {
    const out = Object.entries(o).filter(([k, x]) => f(k, x));
    return out.length === Object.keys(o).length ? o : Object.fromEntries(out);
  };
  const kept = keep(b.seen, k => keys.has(k) || muted(k));
  const fresh = list.filter(n => !kept[n.key] && !isWaiting(b, n, now));
  const seen = fresh.length ? { ...kept, ...Object.fromEntries(fresh.map(n => [n.key, { at: now }])) } : kept;
  const snooze = keep(b.snooze, (k, s) => (keys.has(k) || muted(k)) && now < s.till + BACK_LATE);
  const pop = keep(b.pop, k => keys.has(k));
  const { known } = b;
  const came = known ? projects.filter(id => !known.includes(id)) : [...projects];
  const flood = !known || came.length >= FLOOD ? new Set(came) : null;
  const added = flood ? fresh.filter(n => flood.has(n.project) && !isSoon(n, now)).map(n => n.key) : [];
  const left = b.base.filter(k => keys.has(k) || muted(k));
  const base = added.length || left.length !== b.base.length ? [...left, ...added] : b.base;
  const know = known && !came.length && known.length === projects.length ? known : [...projects];
  if (seen === b.seen && snooze === b.snooze && pop === b.pop && base === b.base && know === known) return b;
  return { ...b, seen, snooze, pop, base, known: know };
}

export function readAll(b: Box, list: readonly Notice[]): Box {
  const todo = list.filter(n => isUnread(b, n) || b.base.includes(n.key));
  if (!todo.length) return b;
  const keys = new Set(todo.map(n => n.key));
  return { ...b, seen: { ...b.seen, ...Object.fromEntries(todo.map(n => [n.key, { at: b.seen[n.key]?.at ?? 0, read: n.parts }])) }, base: b.base.filter(k => !keys.has(k)) };
}

export const readOne = (b: Box, n: Notice): Box => readAll(b, [n]);

export function snoozeFor(b: Box, n: Notice, till: number, now: number): Box {
  const end = n.level === 'crit' ? Math.min(till, now + CRIT_MAX) : till;
  return { ...b, snooze: { ...b.snooze, [n.key]: { till: end, parts: n.parts } }, seen: { ...b.seen, [n.key]: { at: b.seen[n.key]?.at ?? now } }, base: b.base.filter(k => k !== n.key) };
}

export const wake = (b: Box, n: Notice): Box => ({ ...b, snooze: without(b.snooze, n.key) });

const clock = (now: number, days: number, hour: number): number => {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, hour).getTime();
};

export function snoozeOptions(n: Notice, now: number): SnoozeOption[] {
  const evening = clock(now, 0, EVENING);
  return [
    { id: 'hour', label: 'На час', till: now + HOUR },
    ...(now < evening ? [{ id: 'evening' as const, label: 'До вечера, 18:00', till: evening }] : []),
    { id: 'morning', label: 'До завтра, 8:00', till: clock(now, 1, MORNING) },
    ...(n.level === 'crit' ? [] : [{ id: 'week' as const, label: 'На неделю', till: clock(now, 7, MORNING) }])
  ];
}

export function inQuiet(q: Quiet, now: number): boolean {
  if (!q.on || q.from === q.to) return false;
  const d = new Date(now);
  const t = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  return q.from < q.to ? t >= q.from && t < q.to : t >= q.from || t < q.to;
}

const byRank = (x: Notice, y: Notice): number => NOTICE_TYPES.indexOf(x.type) - NOTICE_TYPES.indexOf(y.type) || (x.day ?? '').localeCompare(y.day ?? '') || (x.at ?? 0) - (y.at ?? 0) || x.name.localeCompare(y.name, 'ru');

export function arrange(b: Box, list: readonly Notice[], now: number, project = ''): NoticeView {
  const shown = list.filter(n => !isWaiting(b, n, now));
  const later = shown.filter(n => isSnoozed(b, n, now));
  const open = shown.filter(n => !later.includes(n)).sort(byRank);
  const pile = open.filter(n => b.base.includes(n.key) && isUnread(b, n));
  const old = pile.length > 1 ? pile : [];
  const rest = open.filter(n => !old.includes(n));
  const day = localDay(now);
  const isToday = (n: Notice): boolean => isSoon(n, now) || localDay(b.seen[n.key]?.at || now) === day;
  const calm = rest.filter(n => n.level !== 'crit');
  const mine = (xs: Notice[]): Notice[] => (project ? xs.filter(n => n.project === project) : xs);
  return {
    old: mine(old), crit: mine(rest.filter(n => n.level === 'crit')), today: mine(calm.filter(isToday)), before: mine(calm.filter(n => !isToday(n))),
    later: mine(later.sort((x, y) => b.snooze[x.key].till - b.snooze[y.key].till)),
    count: mine(rest).filter(n => !n.quiet && isUnread(b, n)).length + (mine(old).some(n => !n.quiet) ? 1 : 0)
  };
}

export const countOf = (b: Box, list: readonly Notice[], now: number): number => arrange(b, list, now).count;

export function popOf(b: Box, list: readonly Notice[], now: number): { notice: Notice; stamp: number } | undefined {
  if (inQuiet(b.quiet, now)) return undefined;
  for (const n of list) {
    if (isSnoozed(b, n, now)) continue;
    const back = b.snooze[n.key]?.till;
    const due = [
      ...(back !== undefined && now >= back && now < back + BACK_LATE ? [back] : []),
      ...(n.at !== undefined && now >= n.at - HOUR && now < n.at + POP_LATE ? [n.at] : [])
    ];
    const stamp = due.find(t => (b.pop[n.key] ?? 0) < t);
    if (stamp !== undefined) return { notice: n, stamp };
  }
  return undefined;
}

export const popped = (b: Box, key: string, stamp: number): Box => ({ ...b, pop: { ...b.pop, [key]: stamp } });
