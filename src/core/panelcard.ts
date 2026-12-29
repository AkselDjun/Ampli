import { assembly } from './assembly';
import { panelView } from './boards';
import { calcAll, shieldCount } from './calc';
import { netChecks, netState } from './checks';
import { fmt, groupNo, screenNo } from './format';
import { reorder } from './lineorder';
import type { Mount } from './mounting';
import { feeds, related, upstream } from './panelrel';
import { findGroups } from './passfind';
import { cableName, inCableName, inOf, prioContactor, protFull, uzoName, vrContactor } from './protection';
import type { Calc, Device, Line, Project, Status } from './types';

export interface Served {
  i: number;
  no: string;
  name: string;
  zone: string;
  apps: string[];
}

export interface DevLoad {
  I: number;
  In: number;
  pct: number;
}

export interface DevCard {
  no: string;
  name: string;
  status: Status;
  facts: [string, string][];
  load: DevLoad | null;
  chain: number[];
  serves: Served[];
  notes: string[];
  tips: string[];
}

export type Mark = 'bad' | 'warn' | 'tip' | null;

const lidsOf = (a: Calc): string[] => a.rows.map(x => x.l.id);

const rowOf = (a: Calc, d: Device): number => (d.lid ? a.rows.findIndex(x => x.l.id === d.lid) : -1);

const uzoOf = (a: Calc, d: Device) => (d.kind === 'uzo' ? a.uzos.find(u => u.zone === d.zone) : undefined);

const loadOf = (I: number, In: number | null | undefined): DevLoad | null => (In ? { I, In, pct: Math.round(I / In * 100) } : null);

export function devName(a: Calc, i: number): string {
  const d = a.devs[i];
  const k = rowOf(a, d);
  if (k >= 0) return a.rows[k].l.name.trim() || 'Без названия';
  if (d.kind === 'in') return 'Вводной автомат';
  if (d.kind === 'uzo') return 'УЗО «' + d.zone + '»';
  if (d.kind === 'spd') return 'УЗИП';
  if (vrContactor(d)) return 'Контактор ввода';
  if (d.kind === 'vr') return 'Реле напряжения';
  return prioContactor(d) ? 'Контактор ' + screenNo(d.sub) : 'Реле приоритета';
}

export function devNo(a: Calc, i: number): string {
  const k = rowOf(a, a.devs[i]);
  return k >= 0 ? groupNo(k) : '';
}

function servedBy(a: Calc, i: number): Served[] {
  const own = a.devs[i].lid ? [i] : feeds(a.devs, i, lidsOf(a));
  return own.map(j => rowOf(a, a.devs[j])).filter(k => k >= 0).sort((x, y) => x - y).map(k => {
    const l = a.rows[k].l;
    return { i: k, no: groupNo(k), name: l.name.trim() || 'Без названия', zone: (l.zone ?? '').trim(), apps: l.apps.map(q => q.name.trim()).filter(Boolean) };
  });
}

export function devCard(a: Calc, i: number): DevCard {
  const d = a.devs[i];
  const k = rowOf(a, d);
  const chain = [...upstream(a.devs, i, lidsOf(a)), i].sort((x, y) => Number(x === i) - Number(y === i) || x - y);
  const base = { no: devNo(a, i), name: devName(a, i), chain, serves: servedBy(a, i), notes: [], tips: [], load: null, status: 'ok' as Status };
  if (k >= 0) {
    const { l, r } = a.rows[k];
    const facts: [string, string][] = [[r.rcbo ? 'Дифавтомат' : 'Автомат', protFull(r).replace(/^(Автомат|Дифавтомат) /, '')]];
    if (r.S) facts.push(['Кабель', cableName(r) + (r.len ? ', ' + fmt(r.len, 1) + ' м' : '')]);
    facts.push(['Ток', fmt(r.I, 1) + ' из ' + (r.In ?? '—') + ' А']);
    if (r.limit) facts.push(['Потеря U', fmt(r.drop, 1) + ' из ' + fmt(r.limit, 1) + ' %']);
    if (a.c.supply === 3) facts.push(['Фаза', r.three ? 'L1, L2, L3' : (d.ph ?? 'L1')]);
    if (l.zone?.trim()) facts.push(['Помещение', l.zone.trim()]);
    return { ...base, facts, load: loadOf(r.I, r.In), status: r.status, notes: r.notes, tips: r.tips };
  }
  if (d.kind === 'in') {
    const facts: [string, string][] = [['Автомат', inOf(a)]];
    if (a.inS) facts.push(['Кабель ввода', inCableName(a.c, a.inS)]);
    facts.push(['Ток ввода', fmt(a.Itot, 1) + ' из ' + (a.inIn ?? '—') + ' А'], ['Мощность', fmt(a.P / 1000, 1) + ' кВт']);
    return { ...base, facts, load: loadOf(a.Itot, a.inIn), status: netState(a), notes: netChecks(a).map(x => x.t) };
  }
  const u = uzoOf(a, d);
  if (u) return { ...base, facts: [['Аппарат', uzoName(u)], ['Ток нагрузки', fmt(u.load, 1) + ' из ' + u.In + ' А']], load: loadOf(u.load, u.In), tips: u.tips };
  return { ...base, facts: [['Аппарат', screenNo(d.title)]] };
}

export function devMarks(a: Calc): Mark[] {
  const net = netState(a);
  return a.devs.map(d => {
    const r = a.rows[rowOf(a, d)]?.r;
    if (r) return r.status === 'ok' ? (r.tips.length ? 'tip' : null) : r.status;
    if (d.kind === 'in') return net === 'ok' ? null : net;
    return uzoOf(a, d)?.tips.length ? 'tip' : null;
  });
}

const KIND_WORDS: [RegExp, (d: Device) => boolean][] = [
  [/^(ввод|вводной|вводный)/, d => d.kind === 'in'],
  [/^узо$/, d => d.kind === 'uzo'],
  [/^(дифавтомат|диф)/, d => d.kind === 'rcd'],
  [/^узип/, d => d.kind === 'spd'],
  [/^реле/, d => (d.kind === 'vr' || d.kind === 'prio') && !d.label.startsWith('КМ')],
  [/^(контактор|км)/, d => d.label.startsWith('КМ')]
];

const norm = (s: string): string => s.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

export function findDevs(a: Calc, query: string): number[] {
  const q = norm(query);
  if (!q) return [];
  const kind = KIND_WORDS.find(([rx]) => rx.test(q))?.[1];
  const lids = new Set(findGroups({ ...a, subs: undefined }, q).map(h => h.lid));
  return a.devs.flatMap((d, i) => (kind?.(d) || (d.lid && lids.has(d.lid)) || (d.kind === 'uzo' && q.length > 1 && norm('узо ' + d.zone).includes(q) && q !== 'узо') ? [i] : []));
}

export function litParts(a: Calc, m: Mount, i: number): Set<string> {
  const rel = related(a.devs, i, lidsOf(a));
  const out = new Set<string>(['input', ...[...rel].flatMap(j => ['dev:' + j, 'mark:' + j])]);
  const refs = new Set<string>(['Ввод', 'N ввода', 'PE ввода']);
  rel.forEach(j => {
    const d = a.devs[j];
    const k = rowOf(a, d);
    if (k >= 0) {
      refs.add('Г' + (k + 1));
      out.add('tag:Г' + (k + 1));
    } else if (d.kind !== 'in') refs.add(devName(a, j));
  });
  assembly(a).rails.flatMap(r => r.combs).forEach((c, k) => {
    if (!c.devs.some(g => refs.has(g))) return;
    out.add('comb:' + k);
    refs.add('гребёнка ' + c.devs[0] + '–' + c.devs[c.devs.length - 1]);
  });
  const on = (ref: string): boolean => refs.has(ref.replace(/, выход N$/, ''));
  m.wires.forEach((w, k) => { if (on(w.ref)) out.add('wire:' + k); });
  m.buses.forEach((b, k) => { if (b.holes.some(h => h.t && on(h.t))) out.add('bus:' + k); });
  return out;
}

export function movePlan(lines: Line[], id: string, to: string, zone?: string): Line[] {
  const next = reorder(lines, id, to);
  return zone === undefined ? next : next.map(l => (l.id === id ? { ...l, zone } : l));
}

export function backLines(now: Line[], was: readonly Line[], after: readonly Line[]): Line[] {
  const old = new Map(was.map((l, i) => [l.id, { l, i }]));
  const kept = now.filter(l => old.has(l.id)).sort((x, y) => (old.get(x.id)?.i ?? 0) - (old.get(y.id)?.i ?? 0));
  return [...kept.map(l => {
    const o = old.get(l.id)?.l as Line;
    const put = after.find(x => x.id === l.id);
    const zone = put && l.zone === put.zone ? o.zone : l.zone;
    const phase = put && l.phase === put.phase ? o.phase : l.phase;
    return zone === l.zone && phase === l.phase ? l : { ...l, zone, phase };
  }), ...now.filter(l => !old.has(l.id))];
}

export interface MoveCheck {
  size: number;
  boxes: number;
  grows: boolean;
}

export function moveCheck(p: Project, a: Calc, board: string, id: string, to: string, zone?: string): MoveCheck {
  const lines = movePlan(p.lines, id, to, zone);
  const q = panelView({ ...p, lines }, calcAll(lines, p.cfg), board).a;
  const boxes = shieldCount(q);
  return { size: q.size, boxes, grows: q.size * boxes > a.size * shieldCount(a) };
}
