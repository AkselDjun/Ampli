export type TeamRole = 'work' | 'meas' | 'both';
export type TaskKind = 'build' | 'walk' | 'meas' | 'check';

export interface TeamTask {
  id: string;
  text: string;
  who?: string;
  due?: string;
  kind?: TaskKind;
}

export interface TeamSay {
  id: string;
  by: string;
  at: number;
  text: string;
  re?: string;
}

export interface TeamMark {
  v: string;
  at: number;
  by: string;
}

export interface TeamShare {
  who: string[];
  names: Record<string, string>;
  note?: string;
  tasks?: TeamTask[];
  says?: TeamSay[];
  marks?: Record<string, TeamMark>;
}

export const CREW_MAX = 20;
export const TASKS_MAX = 50;
export const SAYS_MAX = 50;
export const MARKS_MAX = 2000;
export const TASK_TEXT_MAX = 160;
export const SAY_TEXT_MAX = 300;
export const TEAM_NOTE_MAX = 500;
export const PERSON_MAX = 60;
export const MARK_KEY_MAX = 220;
export const MARK_TEXT_MAX = 320;

const KINDS: readonly unknown[] = ['build', 'walk', 'meas', 'check'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

type Loose = Record<string, unknown>;

const loose = (v: unknown): Loose => (v && typeof v === 'object' && !Array.isArray(v) ? v as Loose : {});
export const line = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const key = (v: unknown): string => (typeof v === 'string' ? v.slice(0, 128) : '');
const moment = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

const once = <T extends { id: string }>(list: T[]): T[] => list.filter((x, i) => list.findIndex(y => y.id === x.id) === i);

const normTask = (v: unknown): TeamTask[] => {
  const { id, text, who, due, kind } = loose(v);
  const t = line(text, TASK_TEXT_MAX);
  if (!key(id) || !t) return [];
  return [{ id: key(id), text: t, ...(key(who) ? { who: key(who) } : {}), ...(typeof due === 'string' && DAY.test(due) ? { due } : {}), ...(KINDS.includes(kind) ? { kind: kind as TaskKind } : {}) }];
};

const normSay = (v: unknown): TeamSay[] => {
  const { id, by, at, text, re } = loose(v);
  const t = line(text, SAY_TEXT_MAX);
  const back = line(re, SAY_TEXT_MAX);
  return key(id) && t && moment(at) ? [{ id: key(id), by: key(by), at, text: t, ...(back ? { re: back } : {}) }] : [];
};

export function normMarks(v: unknown): Record<string, TeamMark> {
  const all = Object.entries(loose(v)).flatMap(([k, x]): [string, TeamMark][] => {
    const { v: val, at, by } = loose(x);
    return k.length <= MARK_KEY_MAX && typeof val === 'string' && moment(at) ? [[k, { v: val.slice(0, MARK_TEXT_MAX), at, by: key(by) }]] : [];
  });
  return Object.fromEntries(all.length > MARKS_MAX ? all.sort((a, b) => b[1].at - a[1].at).slice(0, MARKS_MAX) : all);
}

export function normTeam(v: unknown): TeamShare | undefined {
  const o = loose(v);
  if (!Array.isArray(o.who)) return undefined;
  const list = <T extends { id: string }>(x: unknown, read: (y: unknown) => T[], max: number): T[] => (Array.isArray(x) ? once(x.flatMap(read)).slice(0, max) : []);
  const note = typeof o.note === 'string' ? o.note.trim().slice(0, TEAM_NOTE_MAX) : '';
  const tasks = list(o.tasks, normTask, TASKS_MAX);
  const says = list(o.says, normSay, SAYS_MAX);
  const marks = normMarks(o.marks);
  return {
    who: [...new Set(o.who.map(key).filter(Boolean))].slice(0, CREW_MAX),
    names: Object.fromEntries(Object.entries(loose(o.names)).slice(0, CREW_MAX * 4).map(([k, x]) => [key(k), line(x, PERSON_MAX)]).filter(([, x]) => x)),
    ...(note ? { note } : {}),
    ...(tasks.length ? { tasks } : {}),
    ...(says.length ? { says } : {}),
    ...(Object.keys(marks).length ? { marks } : {})
  };
}
