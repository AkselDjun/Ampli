import type { Found, Hole, Pass } from './planfind';
import type { Warp } from './planlean';
import { spotAt } from './planlean';
import type { Sizes } from './plansigns';
import { areaOff } from './plansigns';
import type { PlanGap, PlanLevel, PlanRoom, Swing } from './planpoints';
import { PLAN_GAPS, PLAN_GRID, PLAN_ROOMS } from './planpoints';
import { GAP_MAX, GAP_MIN, addGap, boxOf, edgesOf, gapFaces, gapFrom, gapWay, holdsGap, insideRoom, nearWall, offOf, roomArea } from './roomplan';
import { hingeOf, sideOf, solveSides, swingOf } from './plansize';

export type Doubt = 'area' | 'size' | 'gap' | 'open' | 'pass';

export interface ReadPlan {
  rooms: PlanRoom[];
  gaps: PlanGap[];
  cal?: PlanLevel['cal'];
  doubts: Record<string, Doubt>;
}

const AREA_NEAR = 0.06;
const AREA_FAR = Math.log(1.6);
const SURE = 0.62;
const PAST_WALL = 300;
const LOGGIA = 1700;
const DOOR_WIDE = 1500;
const ENDS = [0.02, 0.98];

const looks = (lv: Pick<PlanLevel, 'rooms' | 'gaps'>): Record<string, string> => Object.fromEntries([
  ...(lv.rooms ?? []).map(r => [r.id, r.at.join()]),
  ...(lv.gaps ?? []).map(g => [g.id, [g.k, g.x, g.y, g.w].join()])
]);

export function doubtsLeft(got: Pick<ReadPlan, 'rooms' | 'gaps' | 'doubts'>, lv: PlanLevel): Record<string, Doubt> {
  const [was, now] = [looks(got), looks(lv)];
  return Object.fromEntries(Object.entries(got.doubts).filter(([id]) => now[id] !== undefined && now[id] === was[id]));
}

const tenth = (v: number): number => Math.round(v * 10) / 10;

export function calOf(mm: number, ratio: number): NonNullable<PlanLevel['cal']> {
  const y = tenth(PLAN_GRID * ratio * ENDS[1]);
  const [a, b] = ENDS.map(v => v * PLAN_GRID);
  return [a, y, b, y, Math.round((b - a) * mm)];
}

export function planFrom(found: Found, sizes: Sizes | null, names: string[], w: number, h: number, id: () => string): ReadPlan {
  const k = PLAN_GRID / w;
  const ratio = h / w;
  const mm = (sizes?.mm ?? found.mm) / k;
  const doubts: Record<string, Doubt> = {};
  const list = found.rooms.map((at, i) => ({ at: at.map(v => tenth(v * k)), i })).slice(0, PLAN_ROOMS);
  const used = new Map<string, number>();
  const rooms = list.map(({ at, i }, no): PlanRoom => {
    const said = names[i];
    const n = (used.get(said) ?? 0) + 1;
    if (said) used.set(said, n);
    const r: PlanRoom = { id: id(), name: said ? said + (n > 1 ? ' ' + n : '') : 'Помещение ' + (no + 1), at };
    const area = sizes?.areas[i];
    if (sizes && area !== undefined) {
      const off = Math.abs(Math.log(roomArea(at, mm) / area));
      if (off < AREA_FAR) r.area = area;
      if (off > AREA_NEAR) doubts[r.id] = 'area';
    }
    if (found.open[i]) doubts[r.id] ??= 'open';
    const sz = sizes?.sides[i];
    const fit = sz?.some(Boolean) ? solveSides(at, sz, mm) : null;
    if (fit && !fit.sides.length && (area === undefined || Math.abs(roomArea(fit.at, mm) / area - 1) <= Math.max(0.02, areaOff(at, mm, area)))) {
      r.at = fit.at;
      r.sz = sz;
    }
    return r;
  });
  let lv: PlanLevel = { id: '', name: '', ratio, cal: calOf(mm, ratio), ceil: 0, panels: [], pts: [], boxes: [], ...(rooms.length ? { rooms } : {}) };
  const reach = Math.max(600 / mm, 1);
  for (const hole of [...found.holes].sort((a, b) => b.sure - a.sure).slice(0, PLAN_GAPS)) {
    const inner = hole.k === 'win' && innerWindow(rooms, hole, k, mm);
    if (inner && hole.sure < SURE) continue;
    const q: Hole = inner && hole.len * k * mm <= DOOR_WIDE ? { ...hole, k: 'door' } : hole;
    const g = gapOn(lv, q, k, mm, reach, id);
    if (!g) continue;
    lv = addGap(lv, q.k === 'door' && q.leaf ? { ...g, o: turned(g, q, q.leaf) } : g);
    if (q.sure < SURE || inner) doubts[g.id] = 'gap';
  }
  for (const p of found.passes) {
    const g = gapOn(lv, { ...p, k: 'door' }, k, mm, reach, id);
    if (!g || gapFaces(lv, g).length < 2) continue;
    lv = addGap(lv, { ...g, o: 0 });
    doubts[g.id] = 'pass';
  }
  return { rooms, gaps: lv.gaps ?? [], ...(sizes ? { cal: lv.cal } : {}), doubts };
}

function innerWindow(rooms: PlanRoom[], q: Hole, k: number, mm: number): boolean {
  const out = (q.thick * k) / 2 + PAST_WALL / mm;
  return [out, -out].every(d => rooms.some(r => {
    const [l, t, right, b] = boxOf(r.at);
    return insideRoom(r.at, q.x * k - q.uy * d, q.y * k + q.ux * d) && Math.min(right - l, b - t) * mm > LOGGIA;
  }));
}

function turned(g: PlanGap, q: Hole, leaf: Swing): Swing {
  const [x, y] = gapWay(g);
  if (!leaf || x * q.ux + y * q.uy > 0) return leaf;
  return swingOf(hingeOf(leaf) ? 0 : 1, sideOf(leaf) ? 0 : 1);
}

function gapOn(lv: PlanLevel, q: Pass & Pick<Hole, 'k'>, k: number, mm: number, reach: number, id: () => string): PlanGap | null {
  const [x, y, len] = [q.x * k, q.y * k, q.len * k];
  if (len * mm < GAP_MIN || len * mm > GAP_MAX) return null;
  const along = (lv.rooms ?? []).flatMap(r => edgesOf(r.at))
    .filter(e => Math.abs(e.ux * q.ux + e.uy * q.uy) > 0.94)
    .map(e => ({ e, t: (x - e.x) * e.ux + (y - e.y) * e.uy, off: Math.abs(offOf(e, x, y)) }))
    .filter(s => s.off <= reach && s.t > 0 && s.t < s.e.len)
    .sort((a, b) => a.off - b.off)[0];
  if (!along) return null;
  const g = gapFrom(id(), q.k, { edge: along.e }, along.t, len);
  const taken = (lv.gaps ?? []).some(o => holdsGap(along.e, o, -reach, reach) && Math.hypot(o.x - g.x, o.y - g.y) < (o.w + g.w) / 2 * 0.8);
  return taken || !nearWall(lv, g.x, g.y, reach) ? null : g;
}

export interface Shift {
  warp: Warp;
  from: [number, number];
  size: [number, number];
}

export function carried(lv: PlanLevel, { warp, from, size }: Shift): PlanLevel {
  const ratio = size[1] / size[0];
  const cut = (v: number, top: number): number => tenth(Math.min(top, Math.max(0, v)));
  const to = (x: number, y: number): [number, number] => {
    const [u, v] = spotAt(warp, (x / PLAN_GRID) * from[0], (y / PLAN_GRID) * from[0]);
    return [cut((u / size[0]) * PLAN_GRID, PLAN_GRID), cut((v / size[0]) * PLAN_GRID, PLAN_GRID * ratio)];
  };
  const move = <T extends { x: number; y: number }>(q: T): T => {
    const [x, y] = to(q.x, q.y);
    return { ...q, x, y };
  };
  return {
    ...lv,
    ratio,
    ...(lv.cal ? { cal: [...to(lv.cal[0], lv.cal[1]), ...to(lv.cal[2], lv.cal[3]), lv.cal[4]] as PlanLevel['cal'] } : {}),
    ...(lv.riser ? { riser: to(...lv.riser) } : {}),
    panels: lv.panels.map(move),
    pts: lv.pts.map(move),
    boxes: lv.boxes.map(move)
  };
}

export const applied = (lv: PlanLevel, got: ReadPlan & Shift, img?: string): PlanLevel => {
  const base = carried(lv, got);
  return {
    ...base,
    ...(img ? { img } : {}),
    ...(got.cal ? { cal: got.cal } : {}),
    ...(got.rooms.length ? { rooms: got.rooms } : {}),
    ...(got.rooms.length && got.gaps.length ? { gaps: got.gaps } : {})
  };
};
