import type { Line } from './types';
import type { Signs } from './signs';
import type { Extra } from './changes';
import { normSigns } from './signs';
import { appW } from './calc';
import { pn } from './format';
import { xid } from './changes';

export type WalkMark = 'ok' | 'move';

export interface WalkPoint {
  s: WalkMark;
  note?: string;
}

export type WalkCheck = 'tags' | 'ins' | 'photos';

export interface Walk {
  pts?: Record<string, WalkPoint>;
  adds?: string[];
  checks?: Partial<Record<WalkCheck, boolean>>;
  signs?: Signs;
}

export const WALK_CHECKS: readonly { key: WalkCheck; label: string; hint: string }[] = [
  { key: 'tags', label: 'Кабели в коробках и щитке подписаны', hint: 'по номеру группы, чтобы после штукатурки не прозванивать' },
  { key: 'ins', label: 'Изоляция кабелей измерена до штукатурки', hint: 'мегаомметром 1000 В, не меньше 0,5 МОм (ТКП 339-2022, табл. 4.4.46): повреждённый при штроблении кабель дешевле заменить сейчас' },
  { key: 'photos', label: 'Стены с трассами сфотографированы', hint: 'фото с тегом «Стена» попадут в карту скрытой проводки и акт скрытых работ' }
];

export const WALK_ADD_MAX = 30;
const PTS_MAX = 2000;
const NOTE_MAX = 200;
const ADD_MAX_LEN = 120;

export interface WalkItem {
  key: string;
  line: string;
  zone: string;
  name: string;
  n: number;
}

export const NO_ZONE = 'Без помещения';

const pointKey = (line: string, i: number, name: string): string => line + ':' + i + ':' + name.trim().toLowerCase().slice(0, 40);

export function followApps(w: Walk | undefined, was: readonly Line[], now: readonly Line[]): Walk | undefined {
  const pts = w?.pts;
  if (!pts || was === now) return w;
  const left = new Map(now.map(l => [l.id, l]));
  const touched = was.filter(l => left.has(l.id) && left.get(l.id)?.apps !== l.apps);
  if (!touched.length) return w;
  const at = new Map(now.flatMap(l => l.apps.map((a, i) => [a.id, pointKey(l.id, i, a.name)] as const)));
  const marks = touched.flatMap(l => l.apps.flatMap((a, i) => {
    const key = pointKey(l.id, i, a.name);
    return pts[key] ? [{ key, to: at.get(a.id), mark: pts[key] }] : [];
  }));
  if (marks.every(m => m.key === m.to)) return w;
  const next = { ...pts };
  marks.forEach(m => { delete next[m.key]; });
  marks.forEach(m => { if (m.to) next[m.to] = m.mark; });
  return { ...w, pts: next };
}

export function walkPoints(lines: readonly Line[]): WalkItem[] {
  const out: WalkItem[] = [];
  for (const l of lines) {
    l.apps.forEach((a, i) => {
      if (appW(a) <= 0) return;
      out.push({ key: pointKey(l.id, i, a.name), line: l.id, zone: (l.zone ?? '').trim() || NO_ZONE, name: a.name.trim() || 'Прибор', n: Math.max(1, Math.round(pn(a.n, 1))) });
    });
  }
  return out;
}

export function setWalkPoint(w: Walk | undefined, key: string, s: WalkMark | null, note?: string): Walk {
  const pts = { ...(w?.pts ?? {}) };
  if (s === null) delete pts[key];
  else {
    const t = (note ?? (s === 'move' ? pts[key]?.note : undefined) ?? '').trim().slice(0, NOTE_MAX);
    pts[key] = t ? { s, note: t } : { s };
  }
  return { ...(w ?? {}), pts };
}

export function walkStats(w: Walk | undefined, items: readonly WalkItem[]): { total: number; done: number; move: number; adds: number } {
  const pts = w?.pts ?? {};
  const marked = items.filter(i => pts[i.key]);
  return { total: items.length, done: marked.length, move: marked.filter(i => pts[i.key].s === 'move').length, adds: w?.adds?.length ?? 0 };
}

export function walkExtras(w: Walk | undefined, items: readonly WalkItem[], have: readonly Extra[] = []): Extra[] {
  const pts = w?.pts ?? {};
  const moved = items.filter(i => pts[i.key]?.s === 'move').map(i => {
    const note = pts[i.key].note;
    return { src: 'move:' + i.key, name: 'Перенос точки: ' + i.name + ', ' + i.zone + (note ? ' (' + note + ')' : '') };
  });
  const added = (w?.adds ?? []).map(t => ({ src: 'add:' + t, name: 'Дополнительная точка: ' + t }));
  const sent = new Map<string, number>();
  have.forEach(e => { if (e.src) sent.set(e.src, (sent.get(e.src) ?? 0) + 1); });
  return [...moved, ...added].filter(x => {
    const n = sent.get(x.src) ?? 0;
    if (n) sent.set(x.src, n - 1);
    return !n;
  }).map(x => ({ id: xid(), name: x.name.slice(0, 120), qty: 1, unit: 'шт', price: null, src: x.src }));
}

const CHECK_KEYS: readonly WalkCheck[] = WALK_CHECKS.map(c => c.key);

export function normWalk(v: unknown): Walk | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  const out: Walk = {};
  if (o.pts && typeof o.pts === 'object' && !Array.isArray(o.pts)) {
    const pts: Record<string, WalkPoint> = {};
    for (const [k, x] of Object.entries(o.pts as Record<string, unknown>).slice(0, PTS_MAX)) {
      if (!x || typeof x !== 'object' || k.length > 140 || !k.includes(':')) continue;
      const p = x as Record<string, unknown>;
      if (p.s !== 'ok' && p.s !== 'move') continue;
      const note = typeof p.note === 'string' ? p.note.trim().slice(0, NOTE_MAX) : '';
      pts[k] = note ? { s: p.s, note } : { s: p.s };
    }
    if (Object.keys(pts).length) out.pts = pts;
  }
  if (Array.isArray(o.adds)) {
    const adds = o.adds.filter((s): s is string => typeof s === 'string').map(s => s.trim().slice(0, ADD_MAX_LEN)).filter(Boolean).slice(0, WALK_ADD_MAX);
    if (adds.length) out.adds = adds;
  }
  if (o.checks && typeof o.checks === 'object' && !Array.isArray(o.checks)) {
    const c = o.checks as Record<string, unknown>;
    const checks: Partial<Record<WalkCheck, boolean>> = {};
    for (const k of CHECK_KEYS) if (c[k] === true) checks[k] = true;
    if (Object.keys(checks).length) out.checks = checks;
  }
  const signs = normSigns(o.signs);
  if (signs) out.signs = signs;
  return Object.keys(out).length ? out : undefined;
}
