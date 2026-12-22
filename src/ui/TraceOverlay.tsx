import type { Trace, WallRef } from '../core/types';
import { TRACE_GRID, tracePath } from '../core/traces';
import { segText, traceSegs } from '../core/wallsize';
import '../styles/traces.css';

export function TraceOverlay({ traces, cur = -1 }: { traces: Trace[]; cur?: number }) {
  return (
    <svg className="tr-svg" viewBox={'0 0 ' + TRACE_GRID + ' ' + TRACE_GRID} preserveAspectRatio="none" aria-hidden="true">
      {traces.map((t, i) => (
        <g key={i} className={'tr-g' + (i === cur ? ' cur' : '')}>
          <path className="tr-halo" d={tracePath(t)} />
          <path className="tr-line" d={tracePath(t)} />
        </g>
      ))}
    </svg>
  );
}

export function TraceNums({ traces }: { traces: Trace[] }) {
  return (
    <>
      {traces.map((t, i) => (
        <span key={i} className="tr-num" style={{ left: t.pts[0] / TRACE_GRID * 100 + '%', top: t.pts[1] / TRACE_GRID * 100 + '%' }}>{i + 1}</span>
      ))}
    </>
  );
}

export function RefShape({ pts }: { pts: number[] | undefined }) {
  if (!pts || pts.length < 4) return null;
  const d = tracePath({ pts, note: '' }) + (pts.length === 8 ? ' Z' : '');
  return (
    <svg className="tr-svg" viewBox={'0 0 ' + TRACE_GRID + ' ' + TRACE_GRID} preserveAspectRatio="none" aria-hidden="true">
      <path className="tr-ref-halo" d={d} />
      <path className="tr-ref-line" d={d} />
    </svg>
  );
}

export function TraceSizes({ t, wall }: { t: Trace; wall: WallRef | undefined }) {
  const segs = wall ? traceSegs(t, wall) : [];
  if (!wall || !segs.length) return null;
  return (
    <ul className="tr-dims">
      {segs.map((s, i) => <li key={i}>{segText(s, wall)}</li>)}
    </ul>
  );
}
