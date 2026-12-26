import type { CableWay, PlanLevel, PlanMark, PlanPoint, SitePlan, Swing } from './planpoints';
import { PLAN_GRID, PLAN_LEVELS, PLAN_LINE_POINTS, PLAN_POINTS, gangMax, turned } from './planpoints';
import { blankLevel, unitMm } from './floorplan';
import { resolveSizes } from './plansize';
import { addCorner, dropCorner, dropGap, dropRoom, moveCorner, moveFree, moveGap, reshapeRoom } from './roomplan';

export type Target =
  | { k: 'pt'; id: string }
  | { k: 'panel'; board: string }
  | { k: 'box'; line: string }
  | { k: 'riser' }
  | { k: 'cal'; end: 0 | 1 }
  | { k: 'room'; id: string }
  | { k: 'corner'; id: string; i: number; free?: true }
  | { k: 'mid'; id: string; i: number }
  | { k: 'gap'; id: string };

export type PlanStep = 'scale' | 'panel' | 'riser' | 'points';

export interface Snap {
  x: number;
  y: number;
  gx?: number;
  gy?: number;
}

const fit = (v: number, max: number): number => Math.round(Math.min(max, Math.max(0, v)) * 10) / 10;
const inside = (lv: PlanLevel, x: number, y: number): [number, number] => [fit(x, PLAN_GRID), fit(y, PLAN_GRID * lv.ratio)];

const at = (plan: SitePlan, i: number, fn: (lv: PlanLevel) => PlanLevel): SitePlan => ({ ...plan, levels: plan.levels.map((lv, k) => (k === i ? fn(lv) : lv)) });

export const setLevel = (plan: SitePlan, i: number, v: Partial<PlanLevel>): SitePlan => at(plan, i, lv => ({ ...lv, ...v }));

export const planOf = (plan: SitePlan | undefined, lv: PlanLevel): SitePlan => (plan ? addLevel(plan, lv) : { levels: [lv] });

const FLAT = 'Квартира';

export const addLevel = (plan: SitePlan, lv: PlanLevel): SitePlan =>
  plan.levels.length < PLAN_LEVELS ? { ...plan, levels: [...plan.levels.map((q, k) => (k === 0 && q.name === FLAT ? { ...q, name: 'Этаж 1' } : q)), lv] } : plan;

export function dropLevel(plan: SitePlan, i: number): SitePlan | undefined {
  const levels = plan.levels.filter((_lv, k) => k !== i);
  return levels.length ? { ...plan, levels } : undefined;
}

export function levelName(plan: SitePlan | undefined, house: boolean): string {
  if (!plan) return house ? 'Этаж 1' : FLAT;
  let n = plan.levels.length + 1;
  while (plan.levels.some(l => l.name === 'Этаж ' + n)) n++;
  return 'Этаж ' + n;
}

function clean(p: PlanPoint): PlanPoint {
  const { h, n, t, ...rest } = p;
  const count = Math.min(gangMax(p.k), Math.max(1, Math.round(n ?? 1)));
  return { ...rest, ...(h === undefined ? {} : { h }), ...(count > 1 ? { n: count } : {}), ...(t?.trim() ? { t } : {}) };
}

export const putPoint = (plan: SitePlan, i: number, p: PlanPoint): SitePlan =>
  at(plan, i, lv => {
    const [x, y] = inside(lv, p.x, p.y);
    return { ...lv, pts: [...lv.pts, clean({ ...p, x, y })] };
  });

const countOf = (plan: SitePlan, line: string): number => plan.levels.reduce((n, lv) => n + lv.pts.filter(p => p.line === line).length, 0);

export const lineFull = (plan: SitePlan, i: number, id: string, line?: string): boolean =>
  !!line && plan.levels[i].pts.find(p => p.id === id)?.line !== line && countOf(plan, line) >= PLAN_LINE_POINTS;

export const setPoint = (plan: SitePlan, i: number, id: string, v: Partial<Pick<PlanPoint, 'k' | 'line' | 'h' | 'n' | 't'>>): SitePlan =>
  lineFull(plan, i, id, v.line) ? plan : at(plan, i, lv => ({ ...lv, pts: lv.pts.map(p => (p.id === id ? clean({ ...p, ...v }) : p)) }));

export function putPanel(plan: SitePlan, i: number, board: string, x: number, y: number): SitePlan {
  const was = plan.levels.flatMap(lv => lv.panels).find(p => p.board === board);
  return {
    ...plan,
    levels: plan.levels.map((lv, k) => {
      const panels = lv.panels.filter(p => p.board !== board);
      if (k !== i) return panels.length === lv.panels.length ? lv : { ...lv, panels };
      const [px, py] = inside(lv, x, y);
      return { ...lv, panels: [...panels, { ...was, board, x: px, y: py }] };
    })
  };
}

export const setRiser = (plan: SitePlan, i: number, x: number, y: number): SitePlan => at(plan, i, lv => ({ ...lv, riser: inside(lv, x, y) }));

export const setCal = (plan: SitePlan, i: number, cal: NonNullable<PlanLevel['cal']>): SitePlan =>
  at(plan, i, lv => resolveSizes({ ...lv, cal: [...inside(lv, cal[0], cal[1]), ...inside(lv, cal[2], cal[3]), cal[4]] }));

export function setLoop(plan: SitePlan, line: string, on: boolean): SitePlan {
  const { loops, ...rest } = plan;
  const next = [...(loops ?? []).filter(id => id !== line), ...(on ? [line] : [])];
  return next.length ? { ...rest, loops: next } : rest;
}

export function moveTarget(plan: SitePlan, i: number, t: Target, x: number, y: number): SitePlan {
  if (t.k === 'riser') return setRiser(plan, i, x, y);
  if (t.k === 'panel') return putPanel(plan, i, t.board, x, y);
  if (t.k === 'box') {
    return {
      ...plan,
      levels: plan.levels.map((lv, k) => {
        const boxes = lv.boxes.filter(b => b.line !== t.line);
        if (k !== i) return boxes.length === lv.boxes.length ? lv : { ...lv, boxes };
        const [bx, by] = inside(lv, x, y);
        return { ...lv, boxes: [...boxes, { line: t.line, x: bx, y: by }] };
      })
    };
  }
  return at(plan, i, lv => {
    const [px, py] = inside(lv, x, y);
    if (t.k === 'pt') return { ...lv, pts: lv.pts.map(p => (p.id === t.id ? { ...p, x: px, y: py } : p)) };
    if (t.k === 'gap') return moveGap(lv, t.id, px, py);
    if (t.k === 'corner') {
      const r = lv.rooms?.find(q => q.id === t.id);
      return r ? reshapeRoom(lv, t.id, (t.free ? moveFree : moveCorner)(r.at, t.i, px, py)) : lv;
    }
    if (t.k === 'mid') {
      const r = lv.rooms?.find(q => q.id === t.id);
      return r ? reshapeRoom(lv, t.id, addCorner(r.at, t.i, px, py)) : lv;
    }
    if (t.k === 'room') return lv;
    if (!lv.cal) return lv;
    const [x1, y1, x2, y2, mm] = lv.cal;
    return { ...lv, cal: t.end ? [x1, y1, px, py, mm] : [px, py, x2, y2, mm] };
  });
}

export const dropTarget = (plan: SitePlan, i: number, t: Target): SitePlan =>
  at(plan, i, lv => {
    if (t.k === 'room') return dropRoom(lv, t.id);
    if (t.k === 'gap') return dropGap(lv, t.id);
    if (t.k === 'mid') return lv;
    if (t.k === 'corner') {
      const r = t.free && lv.rooms?.find(q => q.id === t.id);
      return r ? reshapeRoom(lv, t.id, dropCorner(r.at, t.i)) : lv;
    }
    const { cal, riser, ...rest } = lv;
    if (t.k === 'riser') return { ...rest, ...(cal ? { cal } : {}) };
    if (t.k === 'cal') return { ...rest, ...(riser ? { riser } : {}) };
    if (t.k === 'panel') return { ...lv, panels: lv.panels.filter(p => p.board !== t.board) };
    if (t.k === 'box') return { ...lv, boxes: lv.boxes.filter(b => b.line !== t.line) };
    return { ...lv, pts: lv.pts.filter(p => p.id !== t.id) };
  });

const flipSwing = (o: Swing): Swing => ([0, 4, 3, 2, 1] as const)[o];

export function turnLevel(lv: PlanLevel): PlanLevel {
  const s = 1 / lv.ratio;
  const turn = (x: number, y: number): [number, number] => [(PLAN_GRID * lv.ratio - y) * s, x * s];
  const move = <T extends { x: number; y: number }>(p: T): T => {
    const [x, y] = turn(p.x, p.y);
    return { ...p, x, y };
  };
  return {
    ...lv,
    ratio: s,
    ...(lv.cal ? { cal: [...turn(lv.cal[0], lv.cal[1]), ...turn(lv.cal[2], lv.cal[3]), lv.cal[4]] as PlanLevel['cal'] } : {}),
    ...(lv.riser ? { riser: turn(...lv.riser) } : {}),
    panels: lv.panels.map(move),
    pts: lv.pts.map(move),
    boxes: lv.boxes.map(move),
    ...(lv.rooms ? { rooms: lv.rooms.map(r => ({ ...r, at: r.at.flatMap((v, k) => (k % 2 ? [] : turn(v, r.at[k + 1]))) })) } : {}),
    ...(lv.gaps ? { gaps: lv.gaps.map(({ v, a, ...g }) => ({ ...move(g), w: g.w * s, ...(v ? {} : a ? { a: a > 0 ? a - 90 : a + 90 } : { v: true as const }), ...(g.o && (v || (a && a > 0)) ? { o: flipSwing(g.o) } : {}) })) } : {}),
    ...(lv.items ? { items: lv.items.map(q => ({ ...move(q), a: turned((q.a ?? 0) + 90) })) } : {}),
    ...(lv.north === undefined ? {} : { north: turned(lv.north + 90) })
  };
}

export function tiltLevel(lv: PlanLevel, deg: number, ratio: number, scale: number): PlanLevel {
  const a = (deg * Math.PI) / 180;
  const [cx, cy] = [PLAN_GRID / 2, (PLAN_GRID * lv.ratio) / 2];
  const turn = (x: number, y: number): [number, number] => [
    ((x - cx) * Math.cos(a) - (y - cy) * Math.sin(a)) * scale + PLAN_GRID / 2,
    ((x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)) * scale + (PLAN_GRID * ratio) / 2
  ];
  const move = <T extends { x: number; y: number }>(p: T): T => {
    const [x, y] = turn(p.x, p.y);
    return { ...p, x: fit(x, PLAN_GRID), y: fit(y, PLAN_GRID * ratio) };
  };
  return {
    ...lv,
    ratio,
    ...(lv.cal ? { cal: [...turn(lv.cal[0], lv.cal[1]), ...turn(lv.cal[2], lv.cal[3]), lv.cal[4]] as PlanLevel['cal'] } : {}),
    ...(lv.riser ? { riser: turn(...lv.riser) } : {}),
    panels: lv.panels.map(move),
    pts: lv.pts.map(move),
    boxes: lv.boxes.map(move)
  };
}

const spotsOf = (lv: PlanLevel): [number, number][] => [
  ...[...lv.pts, ...lv.panels, ...lv.boxes, ...(lv.gaps ?? [])].map((p): [number, number] => [p.x, p.y]),
  ...(lv.riser ? [lv.riser] : []),
  ...(lv.rooms ?? []).flatMap(r => cornersOf(r.at))
];

export function targetAt(lv: PlanLevel, t: Target): [number, number] | null {
  const own = t.k === 'pt' ? lv.pts.find(p => p.id === t.id)
    : t.k === 'panel' ? lv.panels.find(p => p.board === t.board)
      : t.k === 'gap' ? lv.gaps?.find(g => g.id === t.id) : undefined;
  if (own) return [own.x, own.y];
  if (t.k === 'riser') return lv.riser ?? null;
  if (t.k !== 'corner' && t.k !== 'mid') return null;
  const all = cornersOf(lv.rooms?.find(r => r.id === t.id)?.at ?? []);
  const [a, b] = [all[t.i], all[(t.i + 1) % all.length]];
  return t.k === 'corner' || !a ? a ?? null : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

const cornersOf = (at: number[]): [number, number][] => at.flatMap((v, k): [number, number][] => (k % 2 ? [] : [[v, at[k + 1]]]));

function resize(lv: PlanLevel, ratio: number, k: number, dx = 0, dy = 0): PlanLevel {
  const go = (x: number, y: number): [number, number] => [fit(x * k + dx, PLAN_GRID), fit(y * k + dy, PLAN_GRID * ratio)];
  const move = <T extends { x: number; y: number }>(p: T): T => {
    const [x, y] = go(p.x, p.y);
    return { ...p, x, y };
  };
  return {
    ...lv,
    ratio,
    ...(lv.cal ? { cal: [lv.cal[0] * k + dx, lv.cal[1] * k + dy, lv.cal[2] * k + dx, lv.cal[3] * k + dy, lv.cal[4]] as PlanLevel['cal'] } : {}),
    ...(lv.riser ? { riser: go(...lv.riser) } : {}),
    panels: lv.panels.map(move),
    pts: lv.pts.map(move),
    boxes: lv.boxes.map(move),
    ...(lv.rooms ? { rooms: lv.rooms.map(r => ({ ...r, at: cornersOf(r.at).flatMap(([x, y]) => go(x, y)) })) } : {}),
    ...(lv.gaps ? { gaps: lv.gaps.map(g => ({ ...move(g), w: g.w * k })) } : {}),
    ...(lv.items ? { items: lv.items.map(move) } : {})
  };
}

export const ontoImage = (lv: PlanLevel, ratio: number): PlanLevel => resize(lv, ratio, Math.min(1, ratio / lv.ratio));

export function ontoBlank(lv: PlanLevel, w: number, h: number): { lv?: PlanLevel; need?: [number, number] } {
  const { img: _i, ...rest } = lv;
  void _i;
  const fresh = blankLevel(lv.id, lv.name, w, h);
  const put = (k: number, dx = 0, dy = 0): { lv: PlanLevel } => ({ lv: { ...resize(rest, fresh.ratio, k, dx, dy), cal: fresh.cal } });
  const mm = unitMm(lv);
  const spots = spotsOf(lv);
  if (!mm || !spots.length) return put(Math.min(1, fresh.ratio / lv.ratio));
  const [xs, ys] = [spots.map(s => s[0]), spots.map(s => s[1])];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  const k = mm / unitMm(fresh);
  const [wide, tall] = [(Math.max(...xs) - x) * k, (Math.max(...ys) - y) * k];
  const up = (v: number): number => Math.ceil(v * unitMm(fresh) / 100 - 1e-6) / 10;
  if (wide > PLAN_GRID || tall > PLAN_GRID * fresh.ratio) return { need: [up(wide), up(tall)] };
  return put(k, (PLAN_GRID - wide) / 2 - x * k, (PLAN_GRID * fresh.ratio - tall) / 2 - y * k);
}

export function snapTo(lv: PlanLevel, x: number, y: number, r: number, skip?: Target, walls = false, more: number[] = []): Snap {
  const spots: [number, number][] = [
    ...cornersOf(more),
    ...(walls ? [] : [
      ...lv.pts.filter(p => !(skip?.k === 'pt' && skip.id === p.id)).map((p): [number, number] => [p.x, p.y]),
      ...lv.panels.filter(p => !(skip?.k === 'panel' && skip.board === p.board)).map((p): [number, number] => [p.x, p.y]),
      ...(lv.riser && skip?.k !== 'riser' ? [lv.riser] : [])
    ]),
    ...(lv.rooms ?? []).flatMap(q => (skip?.k !== 'corner' || skip.id !== q.id ? cornersOf(q.at) : skip.free ? cornersOf(q.at).filter((_c, k) => k !== skip.i) : []))
  ];
  const near = (v: number, k: 0 | 1): number | undefined => {
    const best = spots.map(s => s[k]).reduce<number | undefined>((a, b) => (a === undefined || Math.abs(b - v) < Math.abs(a - v) ? b : a), undefined);
    return best !== undefined && Math.abs(best - v) <= r ? best : undefined;
  };
  const gx = near(x, 0);
  const gy = near(y, 1);
  return { x: gx ?? x, y: gy ?? y, ...(gx === undefined ? {} : { gx }), ...(gy === undefined ? {} : { gy }) };
}

export function planStep(plan: SitePlan, i: number, board: string): PlanStep {
  const lv = plan.levels[i];
  if (!unitMm(lv)) return 'scale';
  const home = plan.levels.findIndex(l => l.panels.some(p => p.board === board));
  if (home < 0) return 'panel';
  const split = home !== i || plan.levels.some((l, k) => k !== i && l.riser);
  return split && !lv.riser ? 'riser' : 'points';
}

export function placeLimit(plan: SitePlan, i: number, line: string): 'line' | 'level' | null {
  if (plan.levels[i].pts.length >= PLAN_POINTS) return 'level';
  return countOf(plan, line) >= PLAN_LINE_POINTS ? 'line' : null;
}

export const MARK_FOR: Record<'light' | 'socket' | 'power', PlanMark> = { light: 'l', socket: 's', power: 'o' };

export function setWay(plan: SitePlan, way: CableWay): SitePlan {
  const { way: _was, ways, ...rest } = plan;
  void _was;
  const own = Object.entries(ways ?? {}).filter(([, w]) => w !== way);
  return { ...rest, ...(way === 'ceil' ? {} : { way }), ...(own.length ? { ways: Object.fromEntries(own) } : {}) };
}

export function setLineWay(plan: SitePlan, line: string, way: CableWay): SitePlan {
  const { ways, ...rest } = plan;
  const own = Object.entries(ways ?? {}).filter(([id]) => id !== line);
  if (way !== (plan.way ?? 'ceil')) own.push([line, way]);
  return { ...rest, ...(own.length ? { ways: Object.fromEntries(own) } : {}) };
}

const SIDES: readonly [number, number][] = [[1, 0], [-1, 0], [0, -1], [0, 1]];

export function asideOf(marks: { x: number; y: number }[], x: number, y: number, gap: number): [number, number] {
  const near = (px: number, py: number): number => marks.reduce((m, q) => Math.min(m, Math.hypot(q.x - px, q.y - py)), Infinity);
  if (near(x, y) >= gap * 0.6) return [x, y];
  return SIDES.map(([dx, dy]): [number, number] => [x + dx * gap, y + dy * gap]).reduce((a, b) => (near(...b) > near(...a) + 0.01 ? b : a));
}
