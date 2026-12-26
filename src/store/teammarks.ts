import type { Project } from '../core/types';
import type { TeamMark, TeamRole, TeamShare } from '../core/team';
import type { RawMark } from '../core/teamwork';
import type { Action } from './reducer';
import { reducer } from './reducer';
import { SAYS_MAX } from '../core/team';
import { kindOf, mayMark, restOf, teamMark, valuesOf } from '../core/teamwork';
import { WALK_CHECKS } from '../core/walk';
import { CHECK_ITEMS } from '../core/checklist';
import { same } from '../core/cloudsync';

export interface MarksOf {
  by: string;
  role: TeamRole;
  marks: Record<string, RawMark>;
}

type Marks = Record<string, TeamMark>;

const MEAS = ['zs', 'ins', 'leak', 'rcd'] as const;
const PROTO = ['date', 'device', 'by'] as const;
const find = <T extends string>(list: readonly T[], v: string): T | undefined => list.find(x => x === v);

export function newestMarks(docs: readonly MarksOf[]): Marks {
  const out: Marks = {};
  for (const { by, role, marks } of docs) {
    for (const [k, { v, at }] of Object.entries(marks)) if (mayMark(role, k) && at > (out[k]?.at ?? 0)) out[k] = { v, at, by };
  }
  return out;
}

function actionOf(p: Project, key: string, { v, at }: TeamMark): Action | 'note' | null {
  const rest = restOf(key);
  switch (kindOf(key)) {
    case 'meas': {
      const cut = rest.lastIndexOf(':');
      const field = find(MEAS, rest.slice(cut + 1));
      const id = rest.slice(0, cut);
      return field && p.lines.some(l => l.id === id) ? { t: 'lineMeas', id, field, value: v, at } : null;
    }
    case 'walk': {
      if (!p.lines.some(l => rest.startsWith(l.id + ':'))) return null;
      if (!v) return { t: 'walkPoint', key: rest, s: null };
      const move = v === 'move' || v.startsWith('move:');
      return move || v === 'ok' ? { t: 'walkPoint', key: rest, s: move ? 'move' : 'ok', note: v.slice(5) } : null;
    }
    case 'pre': {
      const c = WALK_CHECKS.find(x => x.key === rest);
      return c ? { t: 'walkCheck', key: c.key, on: !!v } : null;
    }
    case 'add': {
      const i = (p.walk?.adds ?? []).indexOf(rest);
      if (v) return i < 0 ? { t: 'walkAdd', text: rest } : 'note';
      return i < 0 ? 'note' : { t: 'walkAddDel', i };
    }
    case 'check':
      return CHECK_ITEMS.some(c => c.id === rest) ? { t: 'check', id: rest, on: !!v } : null;
    case 'proto': {
      const field = find(PROTO, rest);
      return field ? { t: 'proto', field, value: v } : null;
    }
    case 'task':
      return p.team?.tasks?.some(t => t.id === rest) ? 'note' : null;
    case 'say':
      return 'note';
    default:
      return null;
  }
}

const withSay = (team: TeamShare, id: string, m: TeamMark): TeamShare => {
  if (!m.v || team.says?.some(x => x.id === id)) return team;
  const all = [...(team.says ?? []), { id, by: m.by, at: m.at, text: m.v }].sort((a, b) => a.at - b.at);
  const extra = all.length - SAYS_MAX;
  const old = new Set(all.filter(x => x.re).slice(0, Math.max(0, extra)).map(x => x.id));
  return { ...team, says: all.filter(x => !old.has(x.id)).slice(-SAYS_MAX) };
};

export function applyMarks(p: Project, marks: Marks): Project {
  if (!p.team) return p;
  let q = p;
  let { team } = p;
  const taken: Marks = {};
  const fresh = Object.entries(marks).filter(([k, m]) => m.at > (p.team?.marks?.[k]?.at ?? 0)).sort((a, b) => a[1].at - b[1].at || (a[0] < b[0] ? -1 : 1));
  for (const [k, m] of fresh) {
    const a = actionOf(q, k, m);
    if (!a) continue;
    if (a !== 'note') q = reducer({ list: [q], cur: q.id, sel: '' }, a).list[0];
    if (kindOf(k) === 'say') team = withSay(team, restOf(k), m);
    taken[k] = m;
  }
  return Object.keys(taken).length ? { ...q, team: { ...team, marks: { ...team.marks, ...taken } }, sample: p.sample, updated: p.updated } : p;
}

export function diffMarks(before: Project, after: Project, now: number, seen: Record<string, TeamMark | RawMark> = before.team?.marks ?? {}): Record<string, RawMark> {
  const was = valuesOf(before);
  const next = valuesOf(after);
  const out: Record<string, RawMark> = {};
  for (const k of new Set([...Object.keys(was), ...Object.keys(next)])) if (was[k] !== next[k]) out[k] = teamMark(next[k] ?? '', seen[k], now);
  return out;
}

export function stampOwn(before: Project, after: Project, now: number): Project {
  const { team } = after;
  if (!team?.who.length || before === after) return after;
  if (before.lines === after.lines && before.walk === after.walk && before.checks === after.checks && before.proto === after.proto) return after;
  const own = Object.entries(diffMarks(before, after, now, team.marks)).filter(([k]) => before.team?.marks?.[k] === team.marks?.[k] && lineOf(k, before) && lineOf(k, after));
  if (!own.length) return after;
  return { ...after, team: { ...team, marks: { ...team.marks, ...Object.fromEntries(own.map(([k, m]) => [k, { ...m, by: '' }])) } } };
}

const lineOf = (key: string, p: Project): boolean => {
  const kind = kindOf(key);
  return (kind !== 'meas' && kind !== 'walk') || p.lines.some(l => restOf(key).startsWith(l.id + ':'));
};

const byName = (p: Project): Project => (p.walk?.adds ? { ...p, walk: { ...p.walk, adds: [...p.walk.adds].sort() } } : p);

export function mergeCrew(mine: Project, theirs: Project): Project | null {
  if (!mine.team || !theirs.team) return null;
  const all: Marks = { ...mine.team.marks };
  for (const [k, m] of Object.entries(theirs.team.marks ?? {})) if (m.at > (all[k]?.at ?? 0)) all[k] = m;
  const a = applyMarks(mine, all);
  return same(byName(a), byName(applyMarks(theirs, all))) ? { ...a, updated: Math.max(mine.updated, theirs.updated) + 1 } : null;
}

export function crewView(copy: Project, { marks, mine }: { marks: Marks; mine: Record<string, RawMark> }, me: string): Project {
  const all: Marks = { ...marks };
  for (const [k, m] of Object.entries(mine)) if (m.at > (all[k]?.at ?? 0)) all[k] = { ...m, by: me };
  return applyMarks(copy, all);
}
