import type { Meas, Project, Proto } from './types';
import type { TaskKind, TeamMark, TeamRole, TeamTask } from './team';
import { MARK_KEY_MAX, MARK_TEXT_MAX } from './team';
import { appW } from './calc';
import { lineNos } from './boards';
import { fs, plural, ymd } from './format';
import { CHECK_ITEMS, progress } from './checklist';
import { WALK_CHECKS, walkPoints, walkStats } from './walk';

export const ROLES: [TeamRole, string][] = [['work', 'Монтажник'], ['meas', 'Замерщик'], ['both', 'Монтажник и замерщик']];
export const ROLE_TEXT: Record<TeamRole, string> = {
  work: 'Щиток, порядок сборки и точки обхода. Можно отмечать задачи и обход.',
  meas: 'Группы и чек-лист приёмки. Можно вносить замеры и данные протокола.',
  both: 'Всё, что доступно монтажнику и замерщику.'
};
export const roleName = (r: TeamRole): string => ROLES.find(([id]) => id === r)?.[1] ?? ROLES[0][1];

const COMMON: readonly string[] = ['task', 'say'];
const MAY: Record<TeamRole, readonly string[]> = {
  work: [...COMMON, 'walk', 'pre', 'add'],
  meas: [...COMMON, 'meas', 'check', 'proto'],
  both: [...COMMON, 'walk', 'pre', 'add', 'meas', 'check', 'proto']
};

export const kindOf = (key: string): string => key.slice(0, key.indexOf(':'));
export const restOf = (key: string): string => key.slice(key.indexOf(':') + 1);
export const mayMark = (role: TeamRole, key: string): boolean => key.includes(':') && MAY[role].includes(kindOf(key));

export type CrewTab = 'tasks' | 'panel' | 'walk' | 'meas' | 'check';

const TABS: Record<TeamRole, readonly CrewTab[]> = {
  work: ['tasks', 'panel', 'walk'],
  meas: ['tasks', 'meas', 'check'],
  both: ['tasks', 'panel', 'walk', 'meas', 'check']
};
export const crewTabs = (role: TeamRole): readonly CrewTab[] => TABS[role];

export const TASK_KINDS: { kind: TaskKind; text: string; tab: CrewTab; go: string }[] = [
  { kind: 'build', text: 'Собрать щиток', tab: 'panel', go: 'Открыть щиток' },
  { kind: 'walk', text: 'Пройти обход с заказчиком', tab: 'walk', go: 'Открыть обход' },
  { kind: 'meas', text: 'Сделать замеры', tab: 'meas', go: 'Открыть замеры' },
  { kind: 'check', text: 'Закрыть чек-лист приёмки', tab: 'check', go: 'Открыть чек-лист' }
];

export const kindInfo = (kind: TaskKind | undefined, role: TeamRole): { tab: CrewTab; go: string } | undefined => TASK_KINDS.find(k => k.kind === kind && TABS[role].includes(k.tab));

const MEAS_FIELDS: readonly (keyof Meas)[] = ['zs', 'ins', 'leak', 'rcd'];
const PROTO_FIELDS: readonly (keyof Proto)[] = ['date', 'device', 'by'];

export type RawMark = Omit<TeamMark, 'by'>;

export const teamMark = (v: string, was: TeamMark | RawMark | undefined, now: number): RawMark => ({ v: v.slice(0, MARK_TEXT_MAX), at: Math.max(now, (was?.at ?? 0) + 1) });

export function valuesOf(p: Pick<Project, 'lines' | 'walk' | 'checks' | 'proto'>): Record<string, string> {
  const out: Record<string, string> = {};
  const put = (key: string, v: unknown): void => {
    const t = String(v ?? '');
    if (t.trim() && key.length <= MARK_KEY_MAX) out[key] = t;
  };
  for (const l of p.lines) for (const f of MEAS_FIELDS) put('meas:' + l.id + ':' + f, l.meas?.[f]);
  for (const [k, x] of Object.entries(p.walk?.pts ?? {})) put('walk:' + k, x.note ? x.s + ':' + x.note : x.s);
  for (const t of p.walk?.adds ?? []) put('add:' + t, '1');
  for (const c of WALK_CHECKS) put('pre:' + c.key, p.walk?.checks?.[c.key] ? '1' : '');
  for (const [k, on] of Object.entries(p.checks ?? {})) put('check:' + k, on ? '1' : '');
  for (const f of PROTO_FIELDS) put('proto:' + f, p.proto?.[f]);
  return out;
}

export function teamCopy(p: Project): Partial<Project> {
  const { signs, ...walk } = p.walk ?? {};
  void signs;
  return {
    schema: p.schema,
    id: p.id,
    name: p.name,
    address: p.address,
    created: p.created,
    updated: p.updated,
    cfg: p.cfg,
    lines: p.lines.map(({ notes, ...l }) => {
      void notes;
      return l;
    }),
    ...(p.checks ? { checks: p.checks } : {}),
    ...(p.proto ? { proto: p.proto } : {}),
    ...(p.floor ? { floor: p.floor } : {}),
    ...(p.weak ? { weak: p.weak } : {}),
    ...(p.walk ? { walk } : {}),
    ...(p.team ? { team: p.team } : {})
  };
}

export interface TaskView extends TeamTask {
  done: boolean;
  by?: string;
  at?: number;
  late: boolean;
}

export function tasksOf(p: Pick<Project, 'team'>, today: string): TaskView[] {
  const list = (p.team?.tasks ?? []).map((t): TaskView => {
    const m = p.team?.marks?.['task:' + t.id];
    const done = m?.v === 'done';
    return { ...t, done, ...(done ? { by: m.by, at: m.at } : {}), late: !done && !!t.due && t.due < today };
  });
  const rank = (t: TaskView): string => (t.done ? '1' : '0') + (t.due ?? '9');
  return list.map((t, i) => ({ t, i })).sort((a, b) => rank(a.t).localeCompare(rank(b.t)) || a.i - b.i).map(x => x.t);
}

export interface CrewStats {
  tasks: { done: number; total: number; late: number };
  says: number;
  walk: { done: number; total: number };
  meas: { done: number; total: number };
  check: { done: number; total: number };
}

export function crewStats(p: Project, today: string): CrewStats {
  const tasks = tasksOf(p, today);
  const groups = p.lines.filter(l => !l.feed && l.apps.some(x => appW(x) > 0));
  const walk = walkStats(p.walk, walkPoints(p.lines));
  const check = progress(p.checks, p.cfg.supply === 3);
  return {
    tasks: { done: tasks.filter(t => t.done).length, total: tasks.length, late: tasks.filter(t => t.late).length },
    says: (p.team?.says ?? []).filter(x => !x.re).length,
    walk: { done: walk.done, total: walk.total },
    meas: { done: groups.filter(l => MEAS_FIELDS.some(f => String(l.meas?.[f] ?? '').trim())).length, total: groups.length },
    check: { done: check.done, total: check.total }
  };
}

export interface JournalItem {
  key: string;
  by: string;
  who: string;
  at: number;
  text: string;
}

const JOIN_MS = 30 * 60_000;
const MEAS_TEXT: Record<string, (v: string) => string> = {
  zs: v => 'петля ' + fs(v) + ' Ом',
  ins: v => 'изоляция ' + fs(v) + ' МОм',
  leak: v => 'утечка ' + fs(v) + ' мА',
  rcd: v => 'УЗО ' + fs(v) + ' мс'
};
const PROTO_TEXT: Record<string, (v: string) => string> = { date: v => 'дата ' + ymd(v), device: v => 'прибор ' + v, by: v => 'измерил ' + v };

interface Group {
  key: string;
  by: string;
  at: number;
  from: number;
  marks: [string, TeamMark][];
}

function say(p: Project, kind: string, marks: [string, TeamMark][], nos: Map<string, string>): string {
  const set = marks.filter(([, m]) => m.v);
  const [[first, mark]] = marks;
  const n = marks.length;
  if (kind === 'task') {
    const t = p.team?.tasks?.find(x => x.id === restOf(first));
    return t ? (mark.v === 'done' ? 'Задача сделана: ' : 'Задача снова открыта: ') + t.text : '';
  }
  if (kind === 'say') return mark.v ? 'Вопрос: ' + mark.v : '';
  if (kind === 'meas') {
    const id = restOf(first).slice(0, restOf(first).lastIndexOf(':'));
    const no = nos.get(id);
    if (no === undefined) return '';
    const parts = Object.keys(MEAS_TEXT).flatMap(f => set.filter(([k]) => k.endsWith(':' + f)).map(([, m]) => MEAS_TEXT[f](m.v)));
    return 'Замеры ' + no + ': ' + (parts.join(', ') || 'значение стёрто');
  }
  if (kind === 'walk') return set.length ? 'Обход: отмечено точек ' + set.length : 'Обход: снято отметок ' + n;
  if (kind === 'add') return set.length ? 'Новые точки: ' + set.map(([k]) => restOf(k)).join(', ') : 'Убраны новые точки: ' + marks.map(([k]) => restOf(k)).join(', ');
  if (kind === 'pre') return set.length ? 'Перед штукатуркой: ' + set.map(([k]) => WALK_CHECKS.find(c => c.key === restOf(k))?.label ?? '').filter(Boolean).join(', ') : 'Перед штукатуркой: отметка снята';
  if (kind === 'check') {
    if (!set.length) return 'Чек-лист: снято отметок ' + n;
    return set.length === 1 ? 'Чек-лист: ' + (CHECK_ITEMS.find(c => c.id === restOf(set[0][0]))?.title ?? 'пункт отмечен') : 'Чек-лист: отмечено ' + set.length + ' ' + plural(set.length, ['пункт', 'пункта', 'пунктов']);
  }
  if (kind === 'proto') return 'Протокол: ' + (set.map(([k, m]) => PROTO_TEXT[restOf(k)]?.(m.v) ?? '').filter(Boolean).join(', ') || 'поле очищено');
  return '';
}

export function journal(p: Project, limit: number): JournalItem[] {
  const names = p.team?.names ?? {};
  const nos = new Map<string, string>();
  const no = lineNos(p.lines);
  p.lines.forEach((l, i) => nos.set(l.id, no[i] + ' ' + (l.name.trim() || 'Без названия')));
  const groups: Group[] = [];
  for (const [key, m] of Object.entries(p.team?.marks ?? {}).sort((a, b) => b[1].at - a[1].at)) {
    const kind = kindOf(key);
    const id = kind === 'task' || kind === 'say' ? key : kind === 'meas' ? key.slice(0, key.lastIndexOf(':')) : kind;
    const was = groups.find(g => g.key === id && g.by === m.by && g.from - m.at < JOIN_MS);
    if (was) {
      was.marks.push([key, m]);
      was.from = m.at;
    } else groups.push({ key: id, by: m.by, at: m.at, from: m.at, marks: [[key, m]] });
  }
  const out: JournalItem[] = [];
  for (const g of groups) {
    if (out.length >= limit) break;
    const text = say(p, kindOf(g.marks[0][0]), g.marks, nos);
    if (text) out.push({ key: g.key + g.at, by: g.by, who: names[g.by] || (g.by ? 'Бывший участник' : 'Руководитель'), at: g.at, text });
  }
  return out;
}
