import type { Calc } from './types';
import type { CheckFix } from './checks';
import { adviceTopics, checksOf, tipTopic } from './checks';
import { groupNo } from './format';

export type TodoKind = 'bad' | 'warn' | 'tip';

export interface Todo {
  k: TodoKind;
  title: string;
  text: string;
  groups: string[];
  fix?: CheckFix;
}

const RANK: Record<TodoKind, number> = { bad: 0, warn: 1, tip: 2 };

const short = (t: string): string => t.replace(/\s*\([^)]*\)\.?$/, '');
const first = (t: string): string => t.split(/(?<=\.)\s+(?=[А-ЯЁA-Z])/)[0];

export function todoList(a: Calc): Todo[] {
  const out: Todo[] = [];
  a.rows.forEach((x, i) => {
    if (x.r.empty || x.r.status === 'ok') return;
    out.push({ k: x.r.status === 'bad' ? 'bad' : 'warn', title: groupNo(i) + ' · ' + (x.l.name || 'Без названия'), text: short(x.r.notes[0] ?? x.r.tips[0] ?? ''), groups: [x.l.id] });
  });
  for (const c of checksOf(a)) {
    if (c.k !== 'warn' && c.k !== 'bad') continue;
    if (c.groups?.length && c.t.startsWith('Замечания в')) continue;
    out.push({ k: c.k, title: 'Щиток', text: c.t, groups: c.groups ?? [], ...(c.fix ? { fix: c.fix } : {}) });
  }
  for (const t of [...adviceTopics(a)].sort((x, y) => Number(!!x.room) - Number(!!y.room))) {
    const u = t.room ? a.uzos.find(z => 'Утечка на УЗО «' + z.zone + '»' === t.topic) : undefined;
    const row = a.rows.find(x => x.l.id === t.groups[0]);
    const text = u?.tips[0] ?? row?.r.tips.find(s => tipTopic(s) === t.topic) ?? '';
    out.push({ k: 'tip', title: t.topic, text: short(first(text)), groups: t.groups });
  }
  return out.map((x, i) => ({ x, i })).sort((p, q) => RANK[p.x.k] - RANK[q.x.k] || p.i - q.i).map(v => v.x);
}

export interface Pulse {
  pct: number;
  spare: number;
  inPct: number;
  bad: number;
  warn: number;
  tips: number;
}

export function pulse(a: Calc): Pulse {
  const list = todoList(a);
  const alloc = a.c.alloc;
  return {
    pct: alloc > 0 ? a.P / (alloc * 1000) * 100 : 0,
    spare: alloc - a.P / 1000,
    inPct: a.inIn ? a.Itot / a.inIn * 100 : 0,
    bad: list.filter(x => x.k === 'bad').length,
    warn: list.filter(x => x.k === 'warn').length,
    tips: list.filter(x => x.k === 'tip').length
  };
}
