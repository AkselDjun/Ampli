import type { ReactNode } from 'react';
import type { LineType } from '../../core/types';
import type { PlanGap, PlanLevel, PlanMark, PlanRoom } from '../../core/planpoints';
import { PLAN_GRID } from '../../core/planpoints';
import { gapWay } from '../../core/roomplan';
import type { Leg } from '../../core/floorplan';
import '../../styles/floorplan.css';

export type GlyphKind = PlanMark | 'panel' | 'riser' | 'box' | 'sel' | 'scale' | 'room' | 'path' | 'door' | 'win' | 'corner' | 'mid';

export const MARK_NAME: Record<PlanMark, string> = { s: 'Розетка', w: 'Выключатель', l: 'Светильник', o: 'Вывод кабеля' };
export const MARKS: readonly PlanMark[] = ['s', 'w', 'l', 'o'];

const SHAPE: Record<GlyphKind, ReactNode> = {
  s: <path d="M4 18a8 8 0 0 1 16 0M12 10V5M7 5h10" />,
  w: <><circle cx="8" cy="17" r="3" /><path d="m10 14.6 7-9.6 3.4 2.6" /></>,
  l: <><circle cx="12" cy="12" r="8" /><path d="m6.4 6.4 11.2 11.2M17.6 6.4 6.4 17.6" /></>,
  o: <><path d="M12 3v9" /><circle cx="12" cy="16" r="4" /></>,
  panel: <><rect x="3" y="6" width="18" height="12" rx="1" /><path d="M3 18 21 6v12z" fill="currentColor" /></>,
  riser: <><circle cx="8" cy="16" r="4" /><path d="m11 13 8-8M13 5h6v6" /></>,
  box: <><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /></>,
  room: <path d="M4 4h16v9h-7v7H4z" />,
  path: <><path d="M5 19V9l7-5 7 6v9z" /><path d="M5 19h.01M5 9h.01M12 4h.01M19 10h.01M19 19h.01" strokeWidth={5} /></>,
  door: <path d="M5 20V6a14 14 0 0 1 14 14zM3 20h18" />,
  win: <path d="M3 9h18v6H3zM3 12h18" />,
  corner: <circle cx="12" cy="12" r="4" fill="currentColor" />,
  mid: <path d="M12 6v12M6 12h12" />,
  sel: <path d="m6 3 13 9-6 1.4L10 20z" />,
  scale: <path d="M3 12h18M3 8v8M21 8v8M9 10v4M15 10v4" />
};

export function Glyph({ k, className }: { k: GlyphKind; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {SHAPE[k]}
    </svg>
  );
}

const pairs = (pts: number[]): string => pts.reduce<string[]>((s, v, i) => (i % 2 ? [...s.slice(0, -1), s[s.length - 1] + ',' + v] : [...s, String(v)]), []).join(' ');

export function RouteLines({ legs, lv, t, dim }: { legs: Leg[]; lv: number; t: LineType; dim?: boolean }) {
  return (
    <g className={'pl-route' + (dim ? ' dim' : '')} data-t={t}>
      {legs.filter(g => g.lv === lv).map((g, i) => <polyline key={i} className={'pl-leg ' + g.k} points={pairs(g.pts)} />)}
    </g>
  );
}

export function RoomShapes({ rooms, on, doubts }: { rooms: PlanRoom[]; on?: string; doubts?: Record<string, unknown> }) {
  return (
    <g>
      {rooms.map(r => <polygon key={r.id} className={'pl-room' + (r.id === on ? ' on' : '') + (doubts?.[r.id] ? ' doubt' : '')} points={pairs(r.at)} />)}
    </g>
  );
}

const TICK = 7;

export function GapShapes({ gaps }: { gaps: PlanGap[] }) {
  return (
    <g>
      {gaps.map(g => {
        const [ux, uy] = gapWay(g);
        const at = (t: number, off: number): string => (g.x + ux * t - uy * off).toFixed(1) + ' ' + (g.y + uy * t + ux * off).toFixed(1);
        const h = g.w / 2;
        const line = `M${at(-h, 0)}L${at(h, 0)}`;
        const ends = [-h, h].map(t => `M${at(t, -TICK)}L${at(t, TICK)}`).join('');
        return (
          <g key={g.id}>
            <path className="pl-gap" d={line} />
            <path className="pl-gap-e" d={ends + (g.k === 'win' ? line : '')} />
          </g>
        );
      })}
    </g>
  );
}

export function MoveArrow({ at: [x, y, tx, ty], gap }: { at: number[]; gap: number }) {
  const far = Math.hypot(tx - x, ty - y);
  if (far <= gap * 2) return null;
  const [ux, uy] = [(tx - x) / far, (ty - y) / far];
  const [ex, ey] = [tx - ux * gap, ty - uy * gap];
  const wing = (s: 1 | -1): string => (ex - (ux + uy * s * 0.6) * gap * 0.6).toFixed(1) + ' ' + (ey - (uy - ux * s * 0.6) * gap * 0.6).toFixed(1);
  return <path className="pl-move" d={'M' + (x + ux * gap).toFixed(1) + ' ' + (y + uy * gap).toFixed(1) + 'L' + ex.toFixed(1) + ' ' + ey.toFixed(1) + 'M' + wing(1) + 'L' + ex.toFixed(1) + ' ' + ey.toFixed(1) + 'L' + wing(-1)} />;
}

const MAX_LINES = 120;

export function MetreGrid({ lv, mm }: { lv: PlanLevel; mm: number }) {
  if (!mm) return null;
  const step = 1000 / mm;
  const h = PLAN_GRID * lv.ratio;
  const nx = Math.min(MAX_LINES, Math.floor(PLAN_GRID / step + 1e-6));
  const ny = Math.min(MAX_LINES, Math.floor(h / step + 1e-6));
  const d = [
    ...Array.from({ length: nx }, (_x, i) => 'M' + (i + 1) * step + ' 0V' + h),
    ...Array.from({ length: ny }, (_x, i) => 'M0 ' + (i + 1) * step + 'H' + PLAN_GRID)
  ].join('');
  return <path className="pl-grid" d={d} />;
}
