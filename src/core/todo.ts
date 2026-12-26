import type { Calc } from './types';
import type { CheckFix } from './checks';
import { adviceTopics, checksOf, tipTopic } from './checks';
import type { StageCtx } from './stage';
import type { WaitInfo } from './nudge';
import { waitLabel } from './nudge';
import { allCalcs, allRows, numbered, panelNo } from './boards';
import { groupNo, plural } from './format';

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

export const typicalLens = (a: Calc): string[] => allRows(a).filter(x => !x.r.empty && x.l.lenTyp).map(x => x.l.id);

function panelTodo(a: Calc): Todo[] {
  const out: Todo[] = [];
  a.rows.forEach((x, i) => {
    if (x.r.empty || x.r.status === 'ok') return;
    out.push({ k: x.r.status === 'bad' ? 'bad' : 'warn', title: panelNo(a, groupNo(i)) + ' · ' + (x.l.name.trim() || 'Без названия'), text: short(x.r.notes[0] ?? x.r.tips[0] ?? ''), groups: [x.l.id] });
  });
  for (const c of checksOf(a)) {
    if (c.k !== 'warn' && c.k !== 'bad') continue;
    if (c.groups?.length && c.t.startsWith('Замечания в')) continue;
    out.push({ k: c.k, title: a.c.sub ? 'Щиток «' + a.c.sub.name + '»' : 'Щиток', text: c.t, groups: c.groups ?? [], ...(c.fix && !a.c.sub ? { fix: c.fix } : {}) });
  }
  return out;
}

function panelTips(a: Calc): Todo[] {
  return [...adviceTopics(a)].sort((x, y) => Number(!!x.room) - Number(!!y.room)).map(t => {
    const u = t.room ? a.uzos.find(z => 'Утечка на УЗО «' + z.zone + '»' === t.topic) : undefined;
    const row = a.rows.find(x => x.l.id === t.groups[0]);
    const text = u?.tips[0] ?? row?.r.tips.find(s => tipTopic(s) === t.topic) ?? '';
    return { k: 'tip', title: a.c.sub ? a.c.sub.name + ': ' + t.topic : t.topic, text: short(first(text)), groups: t.groups };
  });
}

export function todoList(a: Calc): Todo[] {
  const out = allCalcs(a).flatMap(panelTodo);
  const typ = typicalLens(a);
  if (typ.length) out.push({ k: 'tip', title: 'Уточните длину: ' + typ.length + ' ' + plural(typ.length, ['группа', 'группы', 'групп']), text: 'Длина взята типовая. От неё зависят потеря напряжения, проверка КЗ и метры кабеля в смете.', groups: typ });
  out.push(...allCalcs(a).flatMap(panelTips));
  return out.map((x, i) => ({ x, i })).sort((p, q) => RANK[p.x.k] - RANK[q.x.k] || p.i - q.i).map(v => v.x);
}

export function stageCtx(a: Calc, wait?: WaitInfo | null): StageCtx {
  const live = allRows(a).filter(x => !x.r.empty && !x.l.feed).length;
  const bad = todoList(a).filter(x => x.k === 'bad');
  const lens = typicalLens(a).length;
  const id = bad[0]?.groups[0];
  const over = a.P / 1000 - a.c.alloc;
  const first = id ? { group: { id, no: numbered(a).find(q => q.x.l.id === id)?.no ?? '' } } : over > 0 ? { over } : undefined;
  return { live, bad: bad.length, ...(bad.length && first ? { first } : {}), ...(lens ? { lens } : {}), ...(wait?.due ? { wait: waitLabel(wait) } : {}) };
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
