import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { arc, pie } from 'd3-shape';
import type { PieArcDatum } from 'd3-shape';
import { fmt } from '../../core/format';
import type { Share } from '../../core/repstats';

const TAU = Math.PI * 2;

const linear = (d: number, r: number) => (v: number): number => (d > 0 ? v / d * r : 0);

function useWidth<T extends HTMLElement>(fallback: number) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = () => setW(Math.max(160, Math.round(el.clientWidth)));
    set();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const toneOf = (v: number, warn: number, bad: number): string => (v > bad ? 'bad' : v > warn ? 'warn' : 'ok');

export function Ring({ value, label, children, size = 64 }: { value: number | null; label: string; children?: ReactNode; size?: number }) {
  const r = size / 2;
  const track = arc<number>().innerRadius(r - 7).outerRadius(r).startAngle(0).endAngle(TAU).cornerRadius(0)(0) ?? '';
  const v = value === null ? 0 : Math.max(0, Math.min(1, value));
  const fill = v > 0 ? arc<number>().innerRadius(r - 7).outerRadius(r).startAngle(0).endAngle(Math.max(0.04, v) * TAU).cornerRadius(3.5)(0) ?? '' : '';
  const tone = value === null ? 'none' : toneOf(value, 0.9, 1);
  return (
    <div className="ring">
      <svg viewBox={`${-r} ${-r} ${size} ${size}`} width={size} height={size} role="img" aria-label={label}>
        <path className="ring-t" d={track} />
        {fill && <path className={'ring-v ' + tone} d={fill} />}
        <text className="ring-n" textAnchor="middle" dy="0.35em">{value === null ? '—' : fmt(value * 100, 0) + '\u202f%'}</text>
      </svg>
      {children && <div className="ring-c">{children}</div>}
    </div>
  );
}

export interface BarDatum {
  id: string;
  label: string;
  sub?: string;
  value: number;
  text: string;
  tone?: string;
}

const ROW = 30;
const BAR = 12;

export function BarChart({ data, mark, markLabel, label, hot, onHot, onPick, max }: {
  data: BarDatum[];
  mark?: number;
  markLabel?: string;
  label: string;
  hot?: string | null;
  onHot?: (id: string | null) => void;
  onPick?: (id: string) => void;
  max?: number;
}) {
  const [ref, w] = useWidth<HTMLDivElement>(320);
  const clipId = useId();
  const lw = Math.min(170, Math.round(w * 0.4));
  const vw = 64;
  const top = mark !== undefined ? 16 : 2;
  const h = top + data.length * ROW;
  const dmax = Math.max(max ?? 0, mark ?? 0, ...data.map(d => d.value), 0.0001);
  const x = linear(dmax, Math.max(40, w - lw - vw - 8));
  const key = (e: KeyboardEvent<SVGGElement>, id: string) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    onPick?.(id);
  };
  const mx = mark !== undefined ? lw + x(mark) : 0;
  return (
    <div className="bars" ref={ref}>
      <svg width={w} height={h} role="group" aria-label={label}>
        <defs><clipPath id={clipId}><rect x={0} y={0} width={lw - 8} height={ROW} /></clipPath></defs>
        {mark !== undefined && (
          <g className="bars-mark" aria-hidden="true">
            <line x1={mx} x2={mx} y1={top - 4} y2={h} />
            {markLabel && <text x={mx} y={10} textAnchor={mx > w - vw - 30 ? 'end' : 'middle'}>{markLabel}</text>}
          </g>
        )}
        {data.map((d, i) => {
          const y0 = top + i * ROW;
          const bw = Math.max(d.value > 0 ? 3 : 0, x(Math.min(d.value, dmax)));
          const on = hot === d.id;
          return (
            <g
              key={d.id}
              className={'bars-r' + (on ? ' on' : '') + (onPick ? ' act' : '')}
              transform={`translate(0,${y0})`}
              tabIndex={onPick ? 0 : undefined}
              role={onPick ? 'button' : undefined}
              onPointerEnter={e => { if (e.pointerType === 'mouse') onHot?.(d.id); }}
              onPointerLeave={e => { if (e.pointerType === 'mouse') onHot?.(null); }}
              onFocus={() => onHot?.(d.id)}
              onBlur={() => onHot?.(null)}
              onClick={() => onPick?.(d.id)}
              onKeyDown={e => key(e, d.id)}
            >
              <rect className="bars-hit" x={0} y={0} width={w} height={ROW} rx={6} />
              <text className="bars-l" x={4} y={ROW / 2} dy="0.35em" clipPath={`url(#${clipId})`}>
                {d.sub && <tspan className="bars-no">{d.sub} </tspan>}
                {d.label + ' '}
              </text>
              <rect className="bars-tr" x={lw} y={(ROW - BAR) / 2} width={x(dmax)} height={BAR} rx={BAR / 2} />
              {bw > 0 && <rect className={'bars-v ' + (d.tone ?? 'ok')} x={lw} y={(ROW - BAR) / 2} width={bw} height={BAR} rx={Math.min(BAR / 2, bw / 2)} />}
              <text className="bars-t" x={w - 4} y={ROW / 2} dy="0.35em" textAnchor="end">{d.text}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}


export function Donut({ data, label, center, sub, cls, hot, onHot, unit = 'кВт', scale = 1000 }: {
  data: Share[];
  label: string;
  center: string;
  sub: string;
  cls: (s: Share, i: number) => string;
  hot?: string | null;
  onHot?: (key: string | null) => void;
  unit?: string;
  scale?: number;
}) {
  const size = 132;
  const r = size / 2;
  const arcs = pie<Share>().value(d => d.w).sort(null).padAngle(0.025)(data);
  const g = arc<PieArcDatum<Share>>().innerRadius(r - 18).outerRadius(r).cornerRadius(3);
  const gOn = arc<PieArcDatum<Share>>().innerRadius(r - 20).outerRadius(r + 3).cornerRadius(3);
  return (
    <div className="donut">
      <svg viewBox={`${-r - 4} ${-r - 4} ${size + 8} ${size + 8}`} width={size + 8} height={size + 8} role="img" aria-label={label + ': ' + data.map(d => d.label + ' ' + fmt(d.part * 100, 0) + ' %').join(', ')}>
        {arcs.map((a, i) => (
          <path key={a.data.key} className={'donut-s ' + cls(a.data, i) + (hot && hot !== a.data.key ? ' dim' : '')} d={(hot === a.data.key ? gOn : g)(a) ?? ''} onPointerEnter={e => { if (e.pointerType === 'mouse') onHot?.(a.data.key); }} onPointerLeave={() => onHot?.(null)} />
        ))}
        <text className="donut-n" textAnchor="middle" dy="-0.1em">{center}</text>
        <text className="donut-u" textAnchor="middle" dy="1.3em">{sub}</text>
      </svg>
      <ul className="donut-l">
        {data.map((d, i) => (
          <li key={d.key} className={hot === d.key ? 'on' : undefined} onPointerEnter={e => { if (e.pointerType === 'mouse') onHot?.(d.key); }} onPointerLeave={() => onHot?.(null)}>
            <i className={'donut-k ' + cls(d, i)} aria-hidden="true" />
            <span className="donut-t">{d.label}</span>
            <span className="donut-v">{fmt(d.w / scale, scale === 1 ? 2 : 1)} {unit}</span>
            <span className="donut-p">{fmt(d.part * 100, 0)} %</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Stack({ data, label, cls, hot, onPick }: {
  data: Share[];
  label: string;
  cls: (s: Share) => string;
  hot?: string | null;
  onPick?: (key: string) => void;
}) {
  const [ref, w] = useWidth<HTMLDivElement>(300);
  const total = data.reduce((s, d) => s + d.w, 0) || 1;
  const gap = 2;
  const x = linear(total, w - gap * Math.max(0, data.length - 1));
  const starts = data.map((_, i) => data.slice(0, i).reduce((s, d) => s + x(d.w), 0) + i * gap);
  return (
    <div className="stack" ref={ref}>
      <svg width={w} height={14} role="img" aria-label={label + ': ' + data.map(d => d.label + ' ' + d.w).join(', ')}>
        {data.map((d, i) => <rect key={d.key} className={'stack-s ' + cls(d) + (hot && hot !== d.key ? ' dim' : '')} x={starts[i]} y={0} width={Math.max(2, x(d.w))} height={14} rx={4} onClick={() => onPick?.(d.key)} />)}
      </svg>
    </div>
  );
}
