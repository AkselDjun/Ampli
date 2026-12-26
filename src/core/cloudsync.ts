import type { Project } from './types';
import { isNewer } from './migrate';
import { normProject, uniqName } from './project';
import { pid } from './ids';
import { liveMark } from './live';
import type { CloudDoc, CloudState, PushItem } from './cloudtypes';

export interface PullPlan {
  put: Project[];
  del: string[];
  clash: string[];
  held: string[];
  state: CloudState;
}

export interface PushPlan {
  items: PushItem[];
  big: string[];
  lost: boolean;
}

export const CLOUD_MAX_BYTES = 1_000_000;

const read = (d: CloudDoc): Project | 'newer' | null => {
  try {
    const o: unknown = JSON.parse(d.data);
    if (isNewer(o)) return 'newer';
    const p = normProject(o, true);
    return p ? { ...p, id: d.id, updated: d.updated } : null;
  } catch (e) {
    void e;
    return null;
  }
};

const sorted = (v: unknown, inApps = false): unknown => {
  if (Array.isArray(v)) return v.map(x => sorted(x, inApps));
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.entries(v).filter(([k]) => !inApps || k !== 'id').sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x, k === 'apps')]));
};
const plain = (p: Project): string => JSON.stringify(sorted({ ...normProject(p, true), updated: 0 }));
export const same = (a: Project, b: Project): boolean => plain(a) === plain(b);

const drop = <T>(o: Record<string, T>, id: string): void => {
  delete o[id];
};

export type JoinVersions = (mine: Project, theirs: Project) => Project | null;

export function planPull(list: Project[], docs: CloudDoc[], from: CloudState, join?: JoinVersions): PullPlan {
  const state: CloudState = { ...from, base: { ...from.base }, sent: { ...from.sent }, sum: { ...from.sum }, del: [...from.del] };
  const plan: PullPlan = { put: [], del: [], clash: [], held: [], state };
  const names = list.map(p => p.name);
  const copy = (p: Project): Project => {
    const name = uniqName(names, p.name + ' (другая версия)');
    names.push(name);
    const { live, signCode, pass, asks, team, ...rest } = p;
    void live;
    void signCode;
    void pass;
    void asks;
    void team;
    return { ...rest, id: pid(), name };
  };
  const heard = (id: string): void => {
    drop(state.sent, id);
    if (state.sum) drop(state.sum, id);
  };
  for (const d of docs) {
    const mine = list.find(p => p.id === d.id);
    const sum = state.sum?.[d.id];
    const base = state.sent[d.id] === d.updated && (sum === undefined || sum === liveMark(d.data)) ? d.updated : state.base[d.id];
    if (d.gone) {
      if (mine && mine.updated === base) plan.del.push(d.id);
      if (mine && mine.updated !== base && mine.updated <= d.updated) plan.put.push({ ...mine, updated: d.updated + 1 });
      if (mine && mine.updated !== base) state.base[d.id] = d.updated;
      else drop(state.base, d.id);
      heard(d.id);
      state.del = state.del.filter(id => id !== d.id);
      continue;
    }
    if (base === d.updated && (mine ? mine.updated >= base : state.del.includes(d.id))) {
      state.base[d.id] = base;
      heard(d.id);
      continue;
    }
    const theirs = read(d);
    if (!theirs || theirs === 'newer') {
      plan.held.push(d.id);
      continue;
    }
    heard(d.id);
    state.del = state.del.filter(id => id !== d.id);
    state.base[d.id] = d.updated;
    if (!mine) {
      plan.put.push(theirs);
    } else if (mine.updated === d.updated && same(mine, theirs)) {
      continue;
    } else if (mine.sample || (base !== undefined && mine.updated <= base) || same(mine, theirs)) {
      plan.put.push(theirs);
    } else {
      const both = join?.(mine, theirs);
      if (both) {
        plan.put.push(both);
        continue;
      }
      plan.clash.push(mine.name);
      if (d.updated >= mine.updated) plan.put.push(theirs, copy(mine));
      else plan.put.push(copy(theirs));
    }
  }
  return plan;
}

export function planPush(list: Project[], state: CloudState, skip: ReadonlySet<string> = new Set()): PushPlan {
  const plan: PushPlan = { items: [], big: [], lost: false };
  const have = new Set(list.map(p => p.id));
  for (const id of state.del) {
    if (!have.has(id) && !skip.has(id) && state.base[id] !== undefined) plan.items.push({ id, updated: state.base[id] + 1, gone: true, data: '', base: state.base[id] });
  }
  for (const id of Object.keys(state.base)) if (!have.has(id) && !skip.has(id) && !state.del.includes(id)) plan.lost = true;
  for (const p of list) {
    const base = state.base[p.id];
    if (p.sample || skip.has(p.id) || p.updated === base) continue;
    if (base !== undefined && p.updated < base) {
      plan.lost = true;
      continue;
    }
    const data = JSON.stringify(p);
    if (new TextEncoder().encode(data).length > CLOUD_MAX_BYTES) plan.big.push(p.name);
    else plan.items.push({ id: p.id, updated: p.updated, gone: false, data, base: base ?? null });
  }
  return plan;
}

export const unsaved = (list: readonly Project[], base: Record<string, number>): string[] => list.filter(p => !p.sample && !((base[p.id] ?? -Infinity) >= p.updated)).map(p => p.name || 'Без названия');

export function noteDeleted(state: CloudState, before: readonly string[], now: readonly string[]): CloudState {
  const left = new Set(now);
  const gone = before.filter(id => !left.has(id) && !state.del.includes(id) && (state.base[id] !== undefined || state.sent[id] !== undefined));
  return gone.length ? { ...state, del: [...state.del, ...gone] } : state;
}

export function dropLost(state: CloudState, list: readonly Project[], held: ReadonlySet<string>): CloudState {
  const have = new Set(list.map(p => p.id));
  return { ...state, base: Object.fromEntries(Object.entries(state.base).filter(([id]) => have.has(id) || held.has(id) || state.del.includes(id))) };
}

export function applyCloud(list: Project[], put: Project[], del: readonly string[]): Project[] {
  const out = list.filter(p => !del.includes(p.id));
  for (const project of put) {
    const at = out.findIndex(p => p.id === project.id);
    if (at < 0) out.push(project);
    else out[at] = project;
  }
  return out;
}
