import type { Line, LineType } from './types';
import type { Part, PartAct, PartPoint, PartPointKind } from './partdata';
import { PART_MAX } from './partdata';
import type { PlanPoint, SitePlan } from './planpoints';
import { PLAN_GRID, PLAN_LINE_POINTS, PLAN_POINTS, PLAN_T_MAX, partOwner } from './planpoints';
import type { Leg } from './floorplan';
import { isRoute, planRoutes } from './floorplan';
import { isPlainName, roomAt } from './roomplan';
import { asLine } from './partcheck';
import { addPoint, lineFor, patchPoint } from './partedit';
import { lineNo, panelSlots } from './partpanel';
import type { PartStep } from './partsteps';
import { nid } from './ids';

export interface MapEnd {
  id: string;
  lv: number;
  x: number;
  y: number;
}

export interface MapSpot extends MapEnd {
  q: PartPoint;
  to?: MapEnd;
}

export interface LeftRow {
  q: PartPoint;
  n: number;
  to: boolean;
}

export type MapSide = 'was' | 'now' | 'all' | 'diff';
export type Power = 'off' | 'on' | 'ask';

export interface MapMark {
  act: PartAct;
  end?: 'from' | 'to';
  line: string;
  no: string;
  hot?: true;
  power?: Power;
}

export interface MapWire {
  id: string;
  type: LineType;
  legs: Leg[];
  hot?: true;
}

export interface MapView {
  plan: SitePlan;
  lines: Line[];
  marks: Map<string, MapMark>;
  wires: MapWire[];
  moves: number[][][];
  panel: boolean;
}

export interface MapEdit {
  part: Part;
  plan: SitePlan;
}

const GHOST: Record<PartPointKind, LineType> = { s: 'socket', o: 'power', w: 'light', l: 'light' };
const ghostId = (k: PartPointKind): string => '?' + GHOST[k];

const endsOf = (plan: SitePlan | undefined): Map<string, MapEnd[]> => {
  const out = new Map<string, MapEnd[]>();
  plan?.levels.forEach((lv, i) => lv.pts.forEach(q => out.set(q.line, [...(out.get(q.line) ?? []), { id: q.id, lv: i, x: q.x, y: q.y }])));
  return out;
};

export function spotsOf(p: Part, plan: SitePlan | undefined): MapSpot[] {
  const ends = endsOf(plan);
  return p.points.flatMap(q => {
    const to = q.act === 'move' ? ends.get(partOwner(q.id, true)) ?? [] : [];
    return (ends.get(partOwner(q.id)) ?? []).slice(0, q.n).map((e, i) => ({ ...e, q, ...(to[i] ? { to: to[i] } : {}) }));
  });
}

export function leftOf(p: Part, plan: SitePlan | undefined): LeftRow[] {
  const spots = spotsOf(p, plan);
  return p.points.flatMap(q => {
    const own = spots.filter(s => s.q.id === q.id);
    const bare = q.act === 'move' ? own.filter(s => !s.to).length : 0;
    return [...(own.length < q.n ? [{ q, n: q.n - own.length, to: false }] : []), ...(bare ? [{ q, n: bare, to: true }] : [])];
  });
}

const inside = (v: number, max: number): number => Math.round(Math.min(max, Math.max(0, v)) * 10) / 10;

export const mapFull = (plan: SitePlan, i: number): boolean => plan.levels[i].pts.length >= PLAN_POINTS;

export function putSpot(p: Part, plan: SitePlan, i: number, id: string, x: number, y: number, to = false): SitePlan | null {
  const row = leftOf(p, plan).find(r => r.q.id === id && r.to === to);
  const line = partOwner(id, to);
  if (!row || !plan.levels[i] || mapFull(plan, i) || (endsOf(plan).get(line)?.length ?? 0) >= PLAN_LINE_POINTS) return null;
  const own: PlanPoint = { id: nid(), k: row.q.k, line, x: inside(x, PLAN_GRID), y: inside(y, PLAN_GRID * plan.levels[i].ratio) };
  return { ...plan, levels: plan.levels.map((lv, k) => (k === i ? { ...lv, pts: [...lv.pts, own] } : lv)) };
}

export const moveSpot = (plan: SitePlan, id: string, x: number, y: number): SitePlan => ({
  ...plan,
  levels: plan.levels.map(lv => (lv.pts.some(q => q.id === id) ? { ...lv, pts: lv.pts.map(q => (q.id === id ? { ...q, x: inside(x, PLAN_GRID), y: inside(y, PLAN_GRID * lv.ratio) } : q)) } : lv))
});

const without = (plan: SitePlan, ids: readonly string[]): SitePlan => ({ ...plan, levels: plan.levels.map(lv => (lv.pts.some(q => ids.includes(q.id)) ? { ...lv, pts: lv.pts.filter(q => !ids.includes(q.id)) } : lv)) });

export function dropSpot(p: Part, plan: SitePlan, id: string): SitePlan {
  const own = spotsOf(p, plan).find(s => s.id === id);
  return without(plan, [id, ...(own?.to ? [own.to.id] : [])]);
}

export const spotAt = (p: Part, plan: SitePlan | undefined, id: string): MapSpot | undefined => spotsOf(p, plan).find(s => s.id === id || s.to?.id === id);

export function setSpot(p: Part, plan: SitePlan, id: string, v: { act?: PartAct; line?: string }): MapEdit {
  const s = spotAt(p, plan, id);
  if (!s) return { part: p, plan };
  const bare = s.to && v.act && v.act !== 'move' ? without(plan, [s.to.id]) : plan;
  if (s.q.n === 1) return { part: patchPoint(p, s.q.id, v), plan: bare };
  if (p.points.length >= PART_MAX.points) return { part: p, plan };
  const own: PartPoint = { ...s.q, id: nid(), n: 1, ...v };
  return {
    part: { ...p, points: p.points.flatMap(q => (q.id === s.q.id ? [{ ...q, n: q.n - 1 }, own] : [q])) },
    plan: { ...bare, levels: bare.levels.map(lv => ({ ...lv, pts: lv.pts.map(q => (q.id === s.id ? { ...q, line: partOwner(own.id) } : q.id === s.to?.id ? { ...q, line: partOwner(own.id, true) } : q)) })) }
  };
}

export function addSpot(p: Part, plan: SitePlan, i: number, k: PartPointKind, act: PartAct, x: number, y: number): MapEdit | null {
  const room = roomAt(plan.levels[i], x, y)?.name.trim() ?? '';
  const zone = room && !isPlainName(room) ? room : (p.rooms.find(r => r.on) ?? p.rooms[0])?.name ?? '';
  const part = addPoint(p, { zone, k, act, line: lineFor(p, zone, k, act) });
  if (part === p) return null;
  const next = putSpot(part, plan, i, part.points[part.points.length - 1].id, x, y);
  return next && { part, plan: next };
}

const drawnLine = (p: Part, q: PartPoint): string => (q.line && p.lines.some(l => l.id === q.line) ? q.line : '');

export function viewPlan(p: Part, plan: SitePlan, side: MapSide, split = 0): MapView {
  const marks = new Map<string, MapMark>();
  const pts = plan.levels.map((): PlanPoint[] => []);
  const moves = plan.levels.map((): number[][] => []);
  const put = (s: MapSpot, e: MapEnd, end?: 'from' | 'to'): void => {
    const line = drawnLine(p, s.q);
    const t = s.q.name?.trim().slice(0, PLAN_T_MAX);
    pts[e.lv].push({ id: e.id, k: s.q.k, line: line || ghostId(s.q.k), x: e.x, y: e.y, ...(t ? { t } : {}) });
    marks.set(e.id, { act: s.q.act, line, no: lineNo(p, line), ...(end ? { end } : {}) });
  };
  const old = (e: MapEnd): boolean => side === 'was' || (side === 'now' && e.x < split);
  spotsOf(p, plan).forEach(s => {
    const { act } = s.q;
    if (side === 'all' || side === 'diff') {
      if (side === 'diff' && act === 'keep') return;
      put(s, s, act === 'move' ? 'from' : undefined);
      if (!s.to) return;
      put(s, s.to, 'to');
      if (s.to.lv === s.lv) moves[s.lv].push([s.x, s.y, s.to.x, s.to.y]);
      return;
    }
    if (act === 'move') {
      if (old(s)) put(s, s, 'from');
      if (s.to && !old(s.to)) put(s, s.to, 'to');
      return;
    }
    if (act === 'keep' || act === 'swap' || (act === 'off') === old(s)) put(s, s);
  });
  const fresh = new Set(side === 'was' ? [] : p.lines.filter(l => l.act === 'new' || l.act === 'swap').map(l => l.id));
  const ghosts = [...new Set(p.points.map(q => ghostId(q.k)))].map((id): Line => ({ id, name: 'Линия неизвестна', type: id.slice(1) as LineType, phase: 'L1', len: 0, apps: [] }));
  const lines = [...p.lines.map(l => asLine(p, l)), ...ghosts];
  const quiet = lines.filter(l => !fresh.has(l.id)).map(l => l.id);
  const shown: SitePlan = { ...plan, levels: plan.levels.map((lv, i) => ({ ...lv, pts: pts[i], boxes: [] })), quiet };
  const base = side === 'now' && split ? viewPlan(p, plan, 'now').plan : shown;
  const routes = planRoutes(base, lines);
  const wires = lines.flatMap((l): MapWire[] => {
    const r = routes.get(l.id);
    return isRoute(r) ? [{ id: l.id, type: l.type, legs: r.legs }] : [];
  });
  return { plan: shown, lines, marks, wires, moves, panel: false };
}

export function wholePlan(p: Part, plan: SitePlan): SitePlan {
  const { quiet, ...rest } = viewPlan(p, plan, 'now').plan;
  void quiet;
  const ids = new Set(p.lines.map(l => l.id));
  return { ...rest, levels: rest.levels.map(lv => ({ ...lv, pts: lv.pts.filter(q => ids.has(q.line)) })) };
}

const BEFORE: readonly PartStep['k'][] = ['shoot', 'find', 'cut', 'off'];

export function stepLooks(p: Part, plan: SitePlan, s: PartStep): MapView {
  const v = viewPlan(p, plan, BEFORE.includes(s.k) ? 'was' : 'now');
  const owner = new Map(spotsOf(p, plan).flatMap(x => [[x.id, x.q.id] as const, ...(x.to ? [[x.to.id, x.q.id] as const] : [])]));
  const slots = s.dead === 'none' || s.dead === 'all' ? [] : panelSlots(p, 'was').filter(x => s.dead.includes(x.key));
  const cut = new Set(slots.flatMap(x => (x.line ? [x.line.id] : [])));
  const acts = new Map(p.lines.map(l => [l.id, l.act]));
  const power = (m: MapMark): Power | undefined => (s.dead === 'none' ? undefined : s.dead === 'all' || cut.has(m.line) || acts.get(m.line) === 'new' ? 'off' : m.line ? 'on' : 'ask');
  const byPoint = s.points.length > 0;
  const marks = new Map([...v.marks].map(([id, m]): [string, MapMark] => {
    const hot = byPoint ? s.points.includes(owner.get(id) ?? '') : s.k !== 'on' && s.lines.includes(m.line);
    const own = power(m);
    return [id, { ...m, ...(hot ? { hot } : {}), ...(own ? { power: own } : {}) }];
  }));
  const wires = v.wires.map(w => (s.lines.includes(w.id) ? { ...w, hot: true as const } : w));
  const moves = s.k === 'put' ? viewPlan(p, plan, 'diff').moves : v.moves;
  return { ...v, marks, wires, moves, panel: s.k === 'cut' || s.k === 'board' };
}

export const stepOnMap = (p: Part, plan: SitePlan | undefined, s: PartStep): boolean => !!plan && s.k !== 'todo' && spotsOf(p, plan).length > 0;
