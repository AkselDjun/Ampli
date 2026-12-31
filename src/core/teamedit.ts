import type { Project } from './types';
import type { TeamMark, TeamRole, TeamShare, TeamTask } from './team';
import { CREW_MAX, SAY_TEXT_MAX, TASKS_MAX, TASK_TEXT_MAX, TEAM_NOTE_MAX, line } from './team';
import { roleName, teamMark } from './teamwork';
import { dfmt } from './format';

const teamOf = (p: Project): TeamShare => p.team ?? { who: [], names: {} };
const withTeam = (p: Project, part: Partial<TeamShare>): Project => {
  const team: TeamShare = { ...teamOf(p), ...part };
  if (!team.note) delete team.note;
  return { ...p, team };
};

export function putWho(p: Project, uid: string, name: string, on: boolean): Project {
  const { who, names } = teamOf(p);
  if (who.includes(uid) === on) return p;
  return withTeam(p, on ? { who: [...who, uid].slice(0, CREW_MAX), names: { ...names, [uid]: name } } : { who: who.filter(x => x !== uid) });
}

export const closeCrew = (p: Project): Project => (teamOf(p).who.length ? withTeam(p, { who: [] }) : p);

export const openCrew = (p: Project, who: readonly string[]): Project => (teamOf(p).who.length ? p : withTeam(p, { who: [...who] }));

export const putNote = (p: Project, note: string): Project => withTeam(p, { note: note.slice(0, TEAM_NOTE_MAX) });

export function putTask(p: Project, t: TeamTask): Project {
  const text = line(t.text, TASK_TEXT_MAX);
  if (!text) return p;
  const next: TeamTask = { id: t.id, text, ...(t.who ? { who: t.who } : {}), ...(t.due ? { due: t.due } : {}), ...(t.kind ? { kind: t.kind } : {}) };
  const tasks = teamOf(p).tasks ?? [];
  if (tasks.some(x => x.id === t.id)) return withTeam(p, { tasks: tasks.map(x => (x.id === t.id ? next : x)) });
  return tasks.length < TASKS_MAX ? withTeam(p, { tasks: [...tasks, next] }) : p;
}

export function delTask(p: Project, id: string): Project {
  const { tasks = [], marks = {} } = teamOf(p);
  const { ['task:' + id]: _, ...rest } = marks;
  void _;
  return withTeam(p, { tasks: tasks.filter(x => x.id !== id), marks: rest });
}

export function backTask(p: Project, was: Project, id: string): Project {
  const old = teamOf(was);
  const { tasks = [], marks = {} } = teamOf(p);
  const at = (old.tasks ?? []).findIndex(x => x.id === id);
  if (at < 0 || tasks.length >= TASKS_MAX || tasks.some(x => x.id === id)) return p;
  const mark = old.marks?.['task:' + id];
  return withTeam(p, { tasks: [...tasks.slice(0, at), (old.tasks ?? [])[at], ...tasks.slice(at)], marks: mark ? { ...marks, ['task:' + id]: mark } : marks });
}

export function tickTask(p: Project, id: string, done: boolean, now: number): Project {
  const { marks = {} } = teamOf(p);
  const key = 'task:' + id;
  const mark: TeamMark = { ...teamMark(done ? 'done' : '', marks[key], now), by: '' };
  return withTeam(p, { marks: { ...marks, [key]: mark } });
}

export function answerSay(p: Project, id: string, text: string): Project {
  const re = line(text, SAY_TEXT_MAX);
  return re ? withTeam(p, { says: (teamOf(p).says ?? []).map(x => (x.id === id ? { ...x, re } : x)) }) : p;
}

export const newPart = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const inviteText = (team: string, role: TeamRole, till: number, url: string): string =>
  'Приглашаю в бригаду «' + team + '» в Ampli, роль: ' + roleName(role).toLowerCase() + '. Откройте ссылку и войдите в аккаунт, чтобы видеть объекты и отмечать работу. Ссылка на одного человека, действует до ' + dfmt(till) + ':\n' + url;
