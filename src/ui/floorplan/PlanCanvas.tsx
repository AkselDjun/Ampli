import { Fragment, useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import type { Line } from '../../core/types';
import type { PlanLevel, PlanPoint, SitePlan } from '../../core/planpoints';
import { PLAN_GRID, ROOM_CORNERS, isSquare } from '../../core/planpoints';
import type { Doubt } from '../../core/planread';
import type { Snap, Target } from '../../core/planedit';
import { tagSpot } from '../../core/plantags';
import { asideOf, moveTarget, snapTo, targetAt } from '../../core/planedit';
import { isRoute, planRoutes, routeOf, unitMm } from '../../core/floorplan';
import { boardName } from '../../core/boards';
import { NB, fmt } from '../../core/format';
import { IconButton } from '../kit';
import { IconPlus } from '../Icons';
import type { GlyphKind } from './PlanArt';
import type { Rect } from '../../core/roomplan';
import { GAP_NAME, clockOrder, isPlainName, isRect, mainRect, roomArea } from '../../core/roomplan';
import type { MapMark, MapWire } from '../../core/partmap';
import { GapShapes, Glyph, MARK_NAME, MetreGrid, MoveArrow, RoomShapes, RouteLines } from './PlanArt';

export type Tool = 'sel' | 'scale' | 'panel' | 'riser' | 's' | 'w' | 'l' | 'o' | 'room' | 'path' | 'door' | 'win';

export interface PlanSkin {
  marks: Map<string, MapMark>;
  wires: MapWire[];
  moves: number[][];
  split: number;
  panel: boolean;
  label: (m: MapMark, p: PlanPoint) => string;
  sign: (m: MapMark) => string;
}

interface View {
  z: number;
  x: number;
  y: number;
}

interface Drag extends Snap {
  t: Target;
}

interface Hold {
  mode: 'tap' | 'pan' | 'drag' | 'pinch' | 'rect';
  id: number;
  x: number;
  y: number;
  target: Target | null;
  touch: boolean;
  view: View;
  gap: number;
}

const PAD = 20;
const ZOOM_MAX = 10;
const ZOOM_STEP = 1.5;
const NEAR_ZOOM = 5;
const SNAP_PX = 8;
const HIT_PX = 16;
const CORNER_PX = 12;
const CLOSE_PX = 24;
const ASIDE_PX = 32;
const TOUCH_SLOP = 8;
const MOUSE_SLOP = 3;
const KEEP_PX = 80;
const SIDE_PX = 26;
const TAG_CHAR = 7;
const TAG_AREA = 50;
const TAG_PAD = 8;
const TAG_LINE = 16;
const MID_PX = 64;
const MOVE_PX = 17;
const LOUPE = 120;
const LOUPE_ZOOM = 2;
const DENSE_PTS = 12;
const DENSE_PX = 90;
const NUDGE_MM = 50;
const HOME: View = { z: 1, x: 0, y: 0 };

export const sameTarget = (a: Target | null, b: Target | null): boolean => !!a && !!b && JSON.stringify(a) === JSON.stringify(b);

const cornerAfter = (t: Extract<Target, { k: 'mid' }>): { at: string } => ({ at: JSON.stringify({ k: 'corner', id: t.id, i: t.i + 1, free: true }) });

const holder = (lv: PlanLevel, id: string): string | undefined => lv.pts.find(p => p.id === id)?.line;

const readTarget = (el: EventTarget | null): Target | null => {
  const raw = el instanceof Element ? el.closest<HTMLElement>('[data-at]')?.dataset.at : undefined;
  return raw ? (JSON.parse(raw) as Target) : null;
};

export function PlanCanvas({ plan, i, lines, nos, url, all, tool, active, sel, draft, path, bent, place, walls, aim, near, doubts, skin, still: calm, onTap, onRect, onSel, onMove, onDrop }: {
  plan: SitePlan;
  i: number;
  lines: Line[];
  nos: Map<string, string>;
  url: string | undefined;
  all: boolean;
  tool: Tool;
  active: string | null;
  sel: Target | null;
  draft: number[];
  path: number[];
  bent: boolean;
  place: string;
  walls: boolean;
  aim?: Rect;
  near?: Rect;
  doubts?: Record<string, Doubt>;
  skin?: PlanSkin;
  still?: boolean;
  onTap: (x: number, y: number) => void;
  onRect: (r: Rect) => void;
  onSel: (t: Target | null) => void;
  onMove: (t: Target, x: number, y: number) => void;
  onDrop: (t: Target) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const clip = useId();
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const hold = useRef<Hold | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0, bar: 0 });
  const [view, setView] = useState<View>(HOME);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [finger, setFinger] = useState(false);
  const [made, setMade] = useState<{ at: string } | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const lv = plan.levels[i];
  const [seen, setSeen] = useState(lv.id);
  if (seen !== lv.id) {
    setSeen(lv.id);
    setView(HOME);
    setDrag(null);
  }
  const w = Math.max(40, Math.min((size.w || 800) - PAD * 2, ((size.h || 600) - (size.bar ? size.bar + PAD / 2 : PAD * 2)) / lv.ratio));
  const h = w * lv.ratio;
  const left = ((size.w || 800) - w) / 2;
  const top = Math.min(((size.h || 600) - h) / 2, Math.max(PAD / 2, (size.h || 600) - h - size.bar));
  const mm = unitMm(lv);

  const clamp = (v: View): View => {
    const x = Math.min((size.w || 800) - KEEP_PX - left, Math.max(KEEP_PX - left - w * v.z, v.x));
    const y = Math.min((size.h || 600) - KEEP_PX - top, Math.max(KEEP_PX - top - h * v.z, v.y));
    return { z: v.z, x, y };
  };
  const zoomAt = (v: View, k: number, px: number, py: number): View => {
    const z = Math.min(ZOOM_MAX, Math.max(1, v.z * k));
    if (z === 1) return HOME;
    const s = z / v.z;
    return clamp({ z, x: px - left - (px - left - v.x) * s, y: py - top - (py - top - v.y) * s });
  };
  const [aimed, setAimed] = useState({ near, size, view });
  if (near !== aimed.near || (near && size !== aimed.size)) {
    let next = view;
    if (near && (near !== aimed.near || view === aimed.view)) {
      const k = w / PLAN_GRID;
      const [ww, hh] = [size.w || 800, (size.h || 600) - size.bar];
      const z = Math.min(NEAR_ZOOM, Math.max(1, Math.min((ww - PAD * 2) / Math.max(1, (near[2] - near[0]) * k), (hh - PAD * 2) / Math.max(1, (near[3] - near[1]) * k))));
      next = z === 1 ? HOME : clamp({ z, x: ww / 2 - left - ((near[0] + near[2]) / 2) * k * z, y: hh / 2 - top - ((near[1] + near[3]) / 2) * k * z });
      setView(next);
    }
    setAimed({ near, size, view: next });
  }
  const unitAt = (px: number, py: number): [number, number] => [((px - left - view.x) / (w * view.z)) * PLAN_GRID, ((py - top - view.y) / (w * view.z)) * PLAN_GRID];
  const reach = (SNAP_PX / (w * view.z)) * PLAN_GRID;
  const bare = walls || tool === 'scale';

  const wheel = useRef<(e: WheelEvent) => void>(() => undefined);
  useEffect(() => {
    wheel.current = e => {
      if (calm) return;
      e.preventDefault();
      const b = box.current?.getBoundingClientRect();
      if (b) setView(v => zoomAt(v, Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.005), e.clientX - b.left, e.clientY - b.top));
    };
  });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const b = bar.current;
      setSize({ w: el.clientWidth, h: el.clientHeight, bar: b && b.offsetWidth > b.offsetHeight ? el.clientHeight - b.offsetTop + PAD / 2 : 0 });
    };
    measure();
    const onWheel = (e: WheelEvent) => wheel.current(e);
    el.addEventListener('wheel', onWheel, { passive: false });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(el);
    return () => {
      el.removeEventListener('wheel', onWheel);
      ro?.disconnect();
    };
  }, []);

  const local = (e: ReactPointerEvent): { x: number; y: number } => {
    const b = box.current?.getBoundingClientRect();
    return { x: e.clientX - (b?.left ?? 0), y: e.clientY - (b?.top ?? 0) };
  };
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button > 0 || (e.target instanceof Element && e.target.closest('.pl-zoom'))) return;
    const at = local(e);
    ptrs.current.set(e.pointerId, at);
    box.current?.setPointerCapture?.(e.pointerId);
    if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()];
      setDrag(null);
      setRect(null);
      hold.current = { mode: 'pinch', id: -1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, target: null, touch: true, view, gap: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
      return;
    }
    if (ptrs.current.size > 2) return;
    hold.current = { mode: 'tap', id: e.pointerId, ...at, target: readTarget(e.target), touch: e.pointerType !== 'mouse', view, gap: 0 };
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!ptrs.current.has(e.pointerId)) return;
    const at = local(e);
    ptrs.current.set(e.pointerId, at);
    const g = hold.current;
    if (!g) return;
    if (g.mode === 'pinch') {
      const [a, b] = [...ptrs.current.values()];
      if (!b) return;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const next = zoomAt(g.view, Math.hypot(a.x - b.x, a.y - b.y) / g.gap, g.x, g.y);
      setView(next.z === 1 ? HOME : clamp({ ...next, x: next.x + mx - g.x, y: next.y + my - g.y }));
      return;
    }
    if (g.id !== e.pointerId) return;
    if (g.mode === 'tap' && Math.hypot(at.x - g.x, at.y - g.y) > (g.touch ? TOUCH_SLOP : MOUSE_SLOP)) {
      g.mode = g.target && !calm && (!g.touch || g.target.k === 'corner' || g.target.k === 'mid' || sameTarget(g.target, sel)) ? 'drag' : tool === 'room' && !g.target ? 'rect' : 'pan';
      setFinger(g.mode === 'drag' && g.touch);
    }
    if (g.mode === 'pan') setView(clamp({ z: g.view.z, x: g.view.x + at.x - g.x, y: g.view.y + at.y - g.y }));
    if (g.mode === 'rect') {
      const a = snapTo(lv, ...unitAt(g.x, g.y), reach, undefined, bare);
      const b = snapTo(lv, ...unitAt(at.x, at.y), reach, undefined, bare);
      const max = PLAN_GRID * lv.ratio;
      const cut = (v: number, top: number): number => Math.min(top, Math.max(0, v));
      setRect([cut(Math.min(a.x, b.x), PLAN_GRID), cut(Math.min(a.y, b.y), max), cut(Math.max(a.x, b.x), PLAN_GRID), cut(Math.max(a.y, b.y), max)]);
    }
    if (g.mode === 'drag' && g.target) {
      const [x, y] = unitAt(at.x, at.y);
      setDrag({ t: g.target, ...snapTo(lv, x, y, reach, g.target, bare || g.target.k === 'cal') });
    }
  };
  const end = (e: ReactPointerEvent<HTMLDivElement>, off = false) => {
    if (!ptrs.current.delete(e.pointerId)) return;
    const g = hold.current;
    if (g?.mode === 'pinch') {
      if (!ptrs.current.size) hold.current = null;
      return;
    }
    if (!g || g.id !== e.pointerId) return;
    hold.current = null;
    setFinger(false);
    if (rect) {
      setRect(null);
      if (!off) onRect(rect);
      return;
    }
    if (drag) {
      setDrag(null);
      if (!off) {
        if (drag.t.k !== 'mid') onSel(drag.t);
        onMove(drag.t, drag.x, drag.y);
      }
      return;
    }
    if (off || g.mode !== 'tap') return;
    const [x, y] = unitAt(g.x, g.y);
    const corner = g.target?.k === 'corner' || g.target?.k === 'mid' ? g.target : null;
    if (tool === 'path' && path.length >= 6 && (Math.hypot(x - path[0], y - path[1]) / PLAN_GRID) * w * view.z <= (g.touch ? CLOSE_PX : HIT_PX)) {
      onTap(path[0], path[1]);
      return;
    }
    const spot = g.target && (corner || (tool !== 'sel' && tool !== 'scale')) ? targetAt(lv, g.target) : null;
    const wide = !!spot && (Math.hypot(x - spot[0], y - spot[1]) / PLAN_GRID) * w * view.z > (corner ? CORNER_PX : HIT_PX);
    if (g.target && !wide && (!corner || tool === 'room' || tool === 'sel')) {
      onSel(corner?.k === 'corner' && !corner.free ? { k: 'room', id: corner.id } : g.target);
      return;
    }
    const s = walls && tool !== 'path' && tool !== 'scale' ? { x, y } : snapTo(lv, x, y, reach, undefined, bare, path);
    if (x >= 0 && y >= 0 && x <= PLAN_GRID && y <= PLAN_GRID * lv.ratio) onTap(s.x, s.y);
    else onSel(null);
  };
  const keys = (e: ReactKeyboardEvent, t: Target, x: number, y: number) => {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      onDrop(t);
      return;
    }
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    const step = (mm ? NUDGE_MM / mm : 2) * (e.shiftKey ? 10 : 1);
    if (t.k === 'mid') setMade(cornerAfter(t));
    onMove(t, x + d[0] * step, y + d[1] * step);
  };
  useEffect(() => {
    if (made) [...(box.current?.querySelectorAll<HTMLElement>('.pl-mk') ?? [])].find(q => q.dataset.at === made.at)?.focus({ preventScroll: true });
  }, [made]);
  const zoom = (k: number) => setView(v => zoomAt(v, k, (size.w || 800) / 2, (size.h || 600) / 2));

  const shown = drag ? moveTarget(plan, i, drag.t, drag.x, drag.y) : plan;
  const still = planRoutes(walls || skin ? undefined : plan, lines);
  const held = drag?.t.k === 'pt' ? holder(lv, drag.t.id) : drag?.t.k === 'box' ? drag.t.line : undefined;
  const own = held === undefined ? undefined : lines.find(l => l.id === held);
  const routes = walls || skin || !drag ? still : own ? new Map(still).set(own.id, routeOf(shown, lines, own)) : planRoutes(shown, lines);
  const now = shown.levels[i];
  const typeOf = new Map(lines.map(l => [l.id, l]));
  const mine = active ? routes.get(active) : undefined;
  const boxAt = isRoute(mine) && mine.box?.lv === i ? mine.box : null;
  const boxSpot = boxAt && drag?.t.k !== 'box' ? asideOf([...now.pts, ...now.panels], boxAt.x, boxAt.y, (ASIDE_PX * PLAN_GRID) / Math.max(1, w * view.z)) : undefined;
  const dense = !walls && !skin && mm > 0 && now.pts.length > DENSE_PTS && (w * view.z) / ((PLAN_GRID * mm) / 1000) < DENSE_PX;
  const place100 = (x: number, y: number): CSSProperties => ({ left: x / (PLAN_GRID / 100) + '%', top: y / ((PLAN_GRID * now.ratio) / 100) + '%' });
  const marker = (t: Target, x: number, y: number, k: GlyphKind, label: string, cls: string, no?: string, n?: number, type?: string, spot: [number, number] = [x, y], own?: MapMark) => (
    <button
      key={JSON.stringify(t)}
      type="button"
      className={'pl-mk ' + cls + (sameTarget(t, sel) ? ' on' : '')}
      data-at={JSON.stringify(t)}
      data-t={type}
      data-act={own?.act}
      data-end={own?.end}
      data-power={own?.power}
      data-hot={own?.hot}
      data-tip={drag || tool !== 'sel' ? undefined : label}
      aria-label={label}
      aria-pressed={sameTarget(t, sel)}
      style={place100(...spot)}
      onClick={e => { if (e.detail) return; if (t.k === 'mid') setMade(cornerAfter(t)); onSel(t); }}
      onKeyDown={e => keys(e, t, x, y)}
    >
      <span className="pl-mk-b"><Glyph k={k} />{n && n > 1 ? <span className="pl-mk-n" data-n={n} aria-hidden="true" /> : null}{own && skin?.sign(own) ? <span className="pl-mk-act" aria-hidden="true">{skin.sign(own)}</span> : null}</span>
      {no && <span className="pl-mk-no">{no}</span>}
    </button>
  );
  const roomId = sel?.k === 'room' || sel?.k === 'corner' ? sel.id : '';
  const room = walls ? now.rooms?.find(r => r.id === roomId) : undefined;
  const cal = draft.length === 4 ? draft : !draft.length && (tool === 'scale' || sel?.k === 'cal') ? now.cal : null;
  const calLen = cal && draft.length === 0 && now.cal && now.cal[4] ? fmt(now.cal[4] / 1000, 2) + NB + 'м' : '';
  const style = { width: w, height: h, transform: 'translate(' + (left + view.x) + 'px,' + (top + view.y) + 'px) scale(' + view.z + ')', '--u': 1 / view.z } as CSSProperties;
  return (
    <div
      ref={box}
      className={'pl-stage' + (calm ? ' calm' : '') + (calm && view.z > 1 ? ' near' : '') + (tool === 'sel' ? '' : ' aim') + (drag ? ' drag' : '')}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={e => end(e)}
      onPointerCancel={e => end(e, true)}
    >
      <div className={'pl-sheet' + (dense ? ' dense' : '')} style={style} role="group" aria-label={'План: ' + now.name}>
        {url && <img src={url} alt={'Снимок плана: ' + now.name} draggable={false} />}
        <svg className="pl-svg" viewBox={'0 0 ' + PLAN_GRID + ' ' + PLAN_GRID * now.ratio} preserveAspectRatio="none" aria-hidden="true">
          {!now.img && <MetreGrid lv={now} mm={mm} />}
          {now.rooms && <RoomShapes rooms={now.rooms} on={walls ? roomId : undefined} doubts={walls ? doubts : undefined} />}
          {now.gaps && <GapShapes gaps={now.gaps} />}
          {rect && <path className="pl-rect" d={'M' + rect[0] + ' ' + rect[1] + 'H' + rect[2] + 'V' + rect[3] + 'H' + rect[0] + 'Z'} />}
          {skin && (
            <g className="pl-skin">
              <clipPath id={clip}><rect x={skin.split} y={-PLAN_GRID} width={PLAN_GRID * 3} height={PLAN_GRID * 3} /></clipPath>
              <g clipPath={skin.split ? 'url(#' + clip + ')' : undefined}>{skin.wires.map(q => <RouteLines key={q.id} legs={q.legs} lv={i} t={q.type} dim={!q.hot} />)}</g>
              {skin.moves.map(m => <MoveArrow key={m.join()} at={m} gap={(MOVE_PX * PLAN_GRID) / Math.max(1, w * view.z)} />)}
              {skin.split > 0 && skin.split < PLAN_GRID && <path className="pl-split" d={'M' + skin.split + ' 0V' + PLAN_GRID * now.ratio} />}
            </g>
          )}
          {!walls && all && lines.map(l => {
            const r = routes.get(l.id);
            return l.id !== active && isRoute(r) ? <RouteLines key={l.id} legs={r.legs} lv={i} t={l.type} dim /> : null;
          })}
          {!walls && active && isRoute(mine) && <RouteLines legs={mine.legs} lv={i} t={typeOf.get(active)?.type ?? 'power'} />}
          {drag?.gx !== undefined && <path className="pl-guide" d={'M' + drag.gx + ' 0V' + PLAN_GRID * now.ratio} />}
          {drag?.gy !== undefined && <path className="pl-guide" d={'M0 ' + drag.gy + 'H' + PLAN_GRID} />}
          {path.length > 0 && <polyline className="pl-rect" points={path.join(' ')} />}
          {cal && <path className="pl-cal" d={'M' + cal[0] + ' ' + cal[1] + 'L' + cal[2] + ' ' + cal[3]} />}
        </svg>
        {draft.length > 0 && Array.from({ length: draft.length / 2 }, (_x, k) => <span key={k} className="pl-end" style={place100(draft[k * 2], draft[k * 2 + 1])} aria-hidden="true" />)}
        {Array.from({ length: path.length / 2 }, (_x, k) => <span key={k} className={'pl-end' + (k === 0 && path.length >= 6 ? ' first' : '')} style={place100(path[k * 2], path[k * 2 + 1])} aria-hidden="true" />)}
        {cal && draft.length === 0 && ([0, 1] as const).map(k => marker({ k: 'cal', end: k }, cal[k * 2], cal[k * 2 + 1], 'scale', k ? 'Конец отрезка масштаба' : 'Начало отрезка масштаба', 'end'))}
        {cal && calLen && <span className="pl-cal-t" style={place100((cal[0] + cal[2]) / 2, (cal[1] + cal[3]) / 2)}>{calLen}</span>}
        {walls && (now.rooms ?? []).map(r => {
          const [l, t, right, bottom] = mainRect(r.at);
          const plain = isPlainName(r.name);
          if (plain && !mm) return null;
          const px = (w * view.z) / PLAN_GRID;
          const size = { w: Math.min(Math.max(plain ? 0 : r.name.length * TAG_CHAR, TAG_AREA) + TAG_PAD, plain ? Infinity : Math.max(TAG_AREA, (right - l) * px)), h: (plain ? 0 : TAG_LINE) + (mm ? TAG_LINE : 0) };
          const [tx, ty] = tagSpot({ l: l * px, t: t * px, r: right * px, b: bottom * px }, size, (now.gaps ?? []).map(g => [g.x * px, g.y * px] as const));
          return (
            <span key={r.id} className={'pl-tag' + (r.id === roomId ? ' on' : '')} style={{ ...place100(tx / px, ty / px), maxWidth: plain ? undefined : 'max(5em, ' + (right - l) / (PLAN_GRID / 100) + '% / var(--u))' }} aria-hidden="true">
              {!plain && <b>{r.name}</b>}
              {mm > 0 && <small>{fmt(roomArea(r.at, mm), 1)}{NB}м²</small>}
            </span>
          );
        })}
        {walls && (now.gaps ?? []).map(g => marker({ k: 'gap', id: g.id }, g.x, g.y, g.k, GAP_NAME[g.k] + (mm ? ', ' + fmt((g.w * mm) / 1000, 2) + NB + 'м' : '') + (doubts?.[g.id] ? ', проверьте' : ''), 'gap' + (doubts?.[g.id] ? ' doubt' : '')))}
        {room && mm > 0 && !isRect(room.at) && clockOrder(room.at).map((k, no) => {
          const n = room.at.length;
          const [x, y, nx, ny] = [room.at[k * 2], room.at[k * 2 + 1], room.at[(k * 2 + 2) % n], room.at[(k * 2 + 3) % n]];
          return (Math.hypot(nx - x, ny - y) / PLAN_GRID) * w * view.z > SIDE_PX && <span key={'s' + k} className="pl-side" style={place100(x + (nx - x) * 0.3, y + (ny - y) * 0.3)} aria-hidden="true">{no + 1}</span>;
        })}
        {room && Array.from({ length: room.at.length / 2 }, (_x, k) => {
          const n = room.at.length;
          const [x, y, nx, ny] = [room.at[k * 2], room.at[k * 2 + 1], room.at[(k * 2 + 2) % n], room.at[(k * 2 + 3) % n]];
          const loose = bent || !isSquare(room.at);
          const more = loose && !drag && n < ROOM_CORNERS * 2 && (Math.hypot(nx - x, ny - y) / PLAN_GRID) * w * view.z > MID_PX;
          return (
            <Fragment key={k}>
              {marker({ k: 'corner', id: room.id, i: k, ...(loose ? { free: true as const } : {}) }, x, y, 'corner', 'Угол ' + (k + 1) + ', ' + room.name, 'corner')}
              {more && marker({ k: 'mid', id: room.id, i: k }, (x + nx) / 2, (y + ny) / 2, 'mid', 'Добавить угол между ' + (k + 1) + ' и ' + ((k + 1) % (n / 2) + 1), 'mid')}
            </Fragment>
          );
        })}
        {aim && <span className="pl-aim" style={{ ...place100(aim[0], aim[1]), width: (aim[2] - aim[0]) / (PLAN_GRID / 100) + '%', height: (aim[3] - aim[1]) / ((PLAN_GRID * now.ratio) / 100) + '%' }} aria-hidden="true" onClick={e => { if (!e.isTrusted) onTap((aim[0] + aim[2]) / 2, (aim[1] + aim[3]) / 2); }} />}
        {!walls && now.pts.filter(p => typeOf.has(p.line)).map(p => {
          const l = typeOf.get(p.line) as Line;
          const no = nos.get(p.line) ?? '';
          const own = skin?.marks.get(p.id);
          if (own && skin) return marker({ k: 'pt', id: p.id }, p.x, p.y, p.k, skin.label(own, p), 'part', own.no, undefined, l.type, undefined, own);
          return marker({ k: 'pt', id: p.id }, p.x, p.y, p.k, [MARK_NAME[p.k] + ', группа ' + no, p.n && p.n > 1 ? p.n + NB + 'шт' : '', p.t || l.name].filter(Boolean).join(', '), p.line === active ? 'mine' : 'other', no, p.n, l.type);
        })}
        {!walls && boxAt && active && marker({ k: 'box', line: active }, boxAt.x, boxAt.y, 'box', (boxAt.own ? 'Коробка' : 'Коробка, место подобрано') + ', группа ' + (nos.get(active) ?? ''), boxAt.own ? 'box own' : 'box', undefined, undefined, undefined, boxSpot)}
        {!walls && now.riser && marker({ k: 'riser' }, now.riser[0], now.riser[1], 'riser', 'Стояк между этажами', 'riser')}
        {!walls && now.panels.map(q => {
          const name = q.board ? boardName(typeOf.get(q.board) ?? { name: '' }) : 'Щиток';
          const hot = skin?.panel;
          return q.board && !typeOf.has(q.board) ? null : marker({ k: 'panel', board: q.board }, q.x, q.y, 'panel', q.board ? 'Щиток «' + name + '»' : 'Главный щиток', hot ? 'panel hot' : 'panel', name);
        })}
      </div>
      {place && <button type="button" className="btn sm pl-center" onClick={() => {
        const [x, y] = unitAt((size.w || 800) / 2, (size.h || 600) / 2);
        onTap(Math.min(PLAN_GRID, Math.max(0, x)), Math.min(PLAN_GRID * lv.ratio, Math.max(0, y)));
      }}>{place}</button>}
      {drag && !walls && active && isRoute(mine) && <span className="pl-live mono">{nos.get(active)}: {fmt(mine.len + mine.run.br.reduce((s, m) => s + m, 0), 1)}{NB}м кабеля</span>}
      {drag && finger && url && (() => {
        const px = view.x + (drag.x / PLAN_GRID) * w * view.z;
        const py = view.y + (drag.y / PLAN_GRID) * w * view.z;
        const at = { x: left + px, y: top + py };
        const k = w * view.z * LOUPE_ZOOM;
        return (
          <span
            className={'pl-loupe' + (at.x < (size.w || 800) / 2 && at.y < LOUPE * 1.5 ? ' right' : '')}
            aria-hidden="true"
            style={{ backgroundImage: 'url("' + url + '")', backgroundSize: k + 'px ' + k * now.ratio + 'px', backgroundPosition: LOUPE / 2 - (drag.x / PLAN_GRID) * k + 'px ' + (LOUPE / 2 - (drag.y / PLAN_GRID) * k) + 'px' }}
          />
        );
      })()}
      <div className="pl-zoom" ref={bar} role="group" aria-label="Масштаб просмотра">
        <IconButton label="Ближе" tip="Ближе" disabled={view.z >= ZOOM_MAX} onClick={() => zoom(ZOOM_STEP)}><IconPlus /></IconButton>
        <IconButton label="Дальше" tip="Дальше" disabled={view.z <= 1} onClick={() => zoom(1 / ZOOM_STEP)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg></IconButton>
        <IconButton label="Весь план" tip="Весь план" disabled={view.z === 1 && !view.x && !view.y} onClick={() => setView(HOME)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg></IconButton>
      </div>
    </div>
  );
}
