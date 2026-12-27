import type { Device } from '../core/types';
import { memo } from 'react';

export const MW = 18;
const LIVE_H = 64;
const MINI_H = 46;

type FaceProps = { d: Device; sub: string; dead: boolean; ty?: string; icu?: number | null; mini?: boolean };

const Screw = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <>
    <circle className="f-scr" cx={x} cy={y} r={r} />
    <circle className="f-hi" cx={x - r * 0.3} cy={y - r * 0.3} r={r * 0.45} />
    <path className="f-x" d={'M' + (x - r * 0.62) + ' ' + (y - r * 0.22) + 'L' + (x + r * 0.62) + ' ' + (y + r * 0.22) + 'M' + (x - r * 0.22) + ' ' + (y + r * 0.62) + 'L' + (x + r * 0.22) + ' ' + (y - r * 0.62)} />
  </>
);

function Terminals({ n, y, h, mini }: { n: number; y: number; h: number; mini: boolean }) {
  const cy = y + h / 2;
  return (
    <>
      <rect className="f-tm" x={0.5} y={y} width={n * MW - 1} height={h} rx={1.2} />
      {Array.from({ length: n }, (_, k) => (
        <g key={k}>
          {!mini && <rect className="f-win" x={k * MW + 3.4} y={y + 1.8} width={MW - 6.8} height={h - 3.6} rx={1.3} />}
          <Screw x={k * MW + MW / 2} y={cy} r={mini ? 2.6 : 3.3} />
          {k > 0 && <path className="f-gr" d={'M' + k * MW + ' ' + (y + 0.8) + 'V' + (y + h - 0.8)} />}
        </g>
      ))}
    </>
  );
}

const relay = (d: Device): 'lcd' | 'km' | 'spd' | null => {
  if (d.kind === 'spd') return 'spd';
  if (d.kind !== 'vr' && d.kind !== 'prio') return null;
  return d.label.startsWith('КМ') ? 'km' : 'lcd';
};

export const DevFace = memo(function DevFace({ d, sub, dead, ty, icu, mini = false }: FaceProps) {
  const n = Math.max(1, d.mod);
  const w = n * MW;
  const H = mini ? MINI_H : LIVE_H;
  const th = mini ? 9 : 13;
  const cx = w / 2;
  const lw = n > 1 ? w - 14 : 7.4;
  const rcd = d.kind === 'uzo' || d.kind === 'rcd';
  const special = relay(d);
  const ly = mini ? 18.4 : 19.8;
  const well = mini ? { y: 21, h: 13.4 } : { y: 25, h: 19.4 };
  const lvh = well.h / 2 - 1;
  const st = d.st && d.st !== 'ok' ? ' ' + d.st : '';
  const tyW = ty ? 2.6 + ty.length * 2.3 : 0;
  const tight = n === 1 && !!d.ph;
  const boxW = tight ? 10.2 : 12.4;
  const boxX = !icu ? null : (!sub ? (tight ? w - 6.1 : cx) : (n > 1 ? w - 8.4 : null));
  const phW = d.ph === '3' ? 7.4 : (tight ? 5.4 : 6.4);
  const phX = tight ? 1 : 1.8;
  return (
    <svg className={'face k-' + d.kind + (dead ? ' dead' : '')} viewBox={'0 0 ' + w + ' ' + H} preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
      <rect className="f-body" x={0} y={0} width={w} height={H} rx={1.6} />
      <Terminals n={n} y={0.5} h={th - 0.5} mini={mini} />
      <Terminals n={n} y={H - th} h={th - 0.5} mini={mini} />
      <rect className="f-face" x={0.5} y={th} width={w - 1} height={H - th * 2} rx={1} />
      <path className="f-bev" d={'M1.4 ' + (th + 0.5) + 'H' + (w - 1.4)} />
      <rect className="f-shade" x={0.5} y={H - th - 6} width={w - 1} height={6} />
      <text className="f-lb" x={cx} y={ly} textAnchor="middle" fontSize={mini ? (n > 1 || d.label.length < 3 ? 9 : 7.4) : (n > 1 || d.label.length < 4 ? 5.4 : 4.6)}>{d.label}</text>
      {special === 'lcd' && !mini && (
        <>
          <rect className="f-lcd" x={cx - Math.min(13, w / 2 - 2.5)} y={well.y} width={Math.min(26, w - 5)} height={9} rx={1} />
          <text className={'f-lcdt' + (dead ? ' off' : '')} x={cx} y={well.y + 6.6} textAnchor="middle" fontSize={5.6}>{dead ? '- - -' : (d.kind === 'prio' ? 'P1' : '230')}</text>
          <circle className="f-knob" cx={cx - 5} cy={well.y + 14.6} r={2.6} />
          <circle className="f-knob" cx={cx + 5} cy={well.y + 14.6} r={2.6} />
        </>
      )}
      {special === 'spd' && !mini && Array.from({ length: n }, (_, k) => (
        <g key={k}>
          <rect className="f-cart" x={k * MW + 2.4} y={well.y - 1} width={MW - 4.8} height={well.h + 2} rx={1.2} />
          <rect className={'f-flag' + (dead ? ' off' : '')} x={k * MW + 6} y={well.y + 2} width={MW - 12} height={4} rx={0.6} />
        </g>
      ))}
      {special === 'km' && !mini && (
        <>
          <rect className="f-well" x={cx - 6} y={well.y + 2} width={12} height={8} rx={1} />
          <rect className={'f-flag' + (dead ? ' off' : ' km')} x={cx - 4.4} y={well.y + 3.6} width={8.8} height={4.8} rx={0.6} />
          <text className="f-sb" x={cx} y={well.y + 15} textAnchor="middle" fontSize={3.2}>A1 · A2</text>
        </>
      )}
      {(!special || mini) && (
        <>
          {!mini && <rect className={'f-st' + (dead ? ' off' : '')} x={cx - 3.2} y={21.4} width={6.4} height={2.3} rx={0.7} />}
          <rect className="f-well" x={cx - lw / 2 - 1.5} y={well.y} width={lw + 3} height={well.h} rx={1.4} />
          <g className="f-lvg">
            <rect className={'f-lv' + st} x={cx - lw / 2} y={well.y + 0.9} width={lw} height={lvh} rx={1.1} />
            <rect className="f-lvhi" x={cx - lw / 2 + 0.8} y={well.y + 1.5} width={lw - 1.6} height={1.4} rx={0.6} />
            {!mini && [3.6, 5.2, 6.8].map(o => <path key={o} className="f-grip" d={'M' + (cx - lw / 2 + 1.2) + ' ' + (well.y + o) + 'H' + (cx + lw / 2 - 1.2)} />)}
          </g>
        </>
      )}
      {!mini && sub && <text className="f-sb" x={boxX === null ? cx : (boxX - 6.2 + (d.ph ? phX + phW : 2)) / 2} y={H - th - 2.6} textAnchor="middle" fontSize={4.2}>{sub}</text>}
      {!mini && icu && boxX !== null ? (
        <>
          <rect className="f-box" x={boxX - boxW / 2} y={H - th - 6.6} width={boxW} height={4.6} rx={0.4} />
          <text className="f-sb" x={boxX} y={H - th - 3.1} textAnchor="middle" fontSize={3}>{Math.round(icu * 1000)}</text>
        </>
      ) : null}
      {!mini && rcd && (
        <>
          <rect className="f-test" x={w - 7.6} y={th + 2} width={5.2} height={5.2} rx={0.9} />
          <text className="f-tt" x={w - 5} y={th + 5.9} textAnchor="middle" fontSize={3.6}>T</text>
        </>
      )}
      {!mini && ty && (
        <>
          <rect className="f-ty" x={2.4} y={th + 2} width={tyW} height={5.2} rx={0.6} />
          <text className="f-tyt" x={2.4 + tyW / 2} y={th + 5.8} textAnchor="middle" fontSize={3.4}>{ty}</text>
        </>
      )}
      {d.arc && (
        <>
          <rect className="f-arc" x={w - 9} y={H - th - 7.4} width={7} height={4.8} rx={0.8} />
          <text className="f-arct" x={w - 5.5} y={H - th - 4} textAnchor="middle" fontSize={3}>ДП</text>
        </>
      )}
      {!mini && d.ph && (
        <>
          <rect className={'f-ph p-' + d.ph} x={phX} y={H - th - 7.4} width={phW} height={4.8} rx={0.8} />
          <text className="f-pht" x={phX + phW / 2} y={H - th - 4} textAnchor="middle" fontSize={3}>{d.ph === '3' ? '3Ф' : d.ph}</text>
        </>
      )}
      <rect className="f-edge" x={0.25} y={0.25} width={w - 0.5} height={H - 0.5} rx={1.6} />
    </svg>
  );
});

export type WireSpec = { n: number; cores: string[]; rel: boolean; dead: boolean };

const WH = 14;

export function WireRow({ cells }: { cells: WireSpec[] }) {
  const total = cells.reduce((m, c) => m + c.n, 0) * MW;
  const starts = cells.map((_, k) => cells.slice(0, k).reduce((m, c) => m + c.n, 0) * MW);
  const out = cells.map((c, k) => {
    const x0 = starts[k];
    if (!c.cores.length) return null;
    const xs = c.cores.length <= c.n
      ? c.cores.map((_, j) => x0 + MW / 2 + j * MW)
      : c.cores.map((_, j) => x0 + (c.n * MW) / 2 + (j - (c.cores.length - 1) / 2) * 5.2);
    return (
      <g key={k} className={'wg' + (c.rel ? ' rel' : '') + (c.dead ? ' dead' : '')}>
        {xs.map((x, j) => {
          const core = c.cores[j];
          const p = 'M' + x + ' 0V' + WH;
          return (
            <g key={j}>
              <path className="w-case" d={p} />
              <path className={'w-c c-' + core} d={p} />
              {core === 'pe' && <path className="w-c c-pe2" d={p} />}
              <path className="w-hi" d={'M' + (x - 0.7) + ' 3V' + WH} />
              {c.rel && !c.dead && <path className="w-flow" d={'M' + x + ' 2V' + WH} />}
              <rect className="w-fer" x={x - 1.3} y={0} width={2.6} height={3} rx={0.5} />
            </g>
          );
        })}
      </g>
    );
  });
  return (
    <svg className="wires" viewBox={'0 0 ' + total + ' ' + WH} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {out}
    </svg>
  );
}

export type BusSpec = { kind: 'n' | 'pe'; name: string; holes: number; terms: string[]; hot: Set<string> };

const HP = 6;

function BusBar({ b }: { b: BusSpec }) {
  const w = b.holes * HP + 10;
  return (
    <svg className={'bus k-' + b.kind} viewBox={'0 0 ' + w + ' 20'} style={{ ['--n' as string]: w / MW }} aria-hidden="true" focusable="false">
      <rect className="bus-ins" x={0} y={3} width={6.5} height={14} rx={1.6} />
      <rect className="bus-ins" x={w - 6.5} y={3} width={6.5} height={14} rx={1.6} />
      {b.kind === 'pe' && <path className="bus-stripe" d={'M0.6 7.5H6M0.6 12.5H6M' + (w - 6) + ' 7.5H' + (w - 0.6) + 'M' + (w - 6) + ' 12.5H' + (w - 0.6)} />}
      <rect className="bus-bar" x={4} y={6} width={w - 8} height={8} rx={0.8} />
      <path className="bus-shine" d={'M5 7.2H' + (w - 5)} />
      {Array.from({ length: b.holes }, (_, k) => {
        const t = b.terms[k];
        const x = 5 + HP / 2 + k * HP;
        return (
          <g key={k} className={'bus-h' + (t ? ' used' : '') + (t && b.hot.has(t) ? ' rel' : '')}>
            {t && <path className={'bus-w ' + (b.kind === 'pe' ? 'c-pe' : 'c-n')} d={'M' + x + ' 10V20'} />}
            {t && b.kind === 'pe' && <path className="bus-w c-pe2" d={'M' + x + ' 10V20'} />}
            <circle className="f-scr" cx={x} cy={10} r={2} />
            <path className="f-x" d={'M' + (x - 1.3) + ' ' + 10 + 'H' + (x + 1.3)} />
          </g>
        );
      })}
    </svg>
  );
}

export function BusRow({ buses }: { buses: BusSpec[] }) {
  return (
    <div className="buses">
      {buses.map(b => (
        <div key={b.name} className="bus-f" role="img" aria-label={b.name + ': занято ' + b.terms.length + ' из ' + b.holes + ' отверстий'}>
          <BusBar b={b} />
          <span className="bus-c" aria-hidden="true">{b.name}<span>{b.terms.length + ' из ' + b.holes}</span></span>
        </div>
      ))}
    </div>
  );
}
