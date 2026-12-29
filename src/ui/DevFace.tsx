import type { Device } from '../core/types';
import { memo } from 'react';

export const MW = 18;
const LIVE_H = 84;
const MINI_H = 46;

type FaceProps = { d: Device; sub: string; dead: boolean; ty?: string; icu?: number | null; mini?: boolean };

const Screw = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <>
    <circle className="f-scr" cx={x} cy={y} r={r} />
    <circle className="f-hi" cx={x - r * 0.28} cy={y - r * 0.32} r={r * 0.5} />
    <path className="f-x" d={'M' + (x - r * 0.62) + ' ' + (y - r * 0.22) + 'L' + (x + r * 0.62) + ' ' + (y + r * 0.22) + 'M' + (x - r * 0.22) + ' ' + (y + r * 0.62) + 'L' + (x + r * 0.22) + ' ' + (y - r * 0.62)} />
  </>
);

function Terminals({ n, y, h, mini }: { n: number; y: number; h: number; mini: boolean }) {
  const cy = y + h / 2;
  return (
    <>
      {Array.from({ length: n }, (_, k) => (
        <g key={k}>
          {!mini && <rect className="f-win" x={k * MW + 3.6} y={cy - 5.2} width={MW - 7.2} height={10.4} rx={1.8} />}
          <Screw x={k * MW + MW / 2} y={cy} r={mini ? 2.6 : 3.7} />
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

const unitsOf = (d: Device): number => (d.kind === 'vr' && relay(d) === 'lcd' && d.mod === 6 ? 3 : 1);

const spdPole = (n: number, k: number): string => (n < 2 ? '' : k === n - 1 ? 'N' : n === 2 ? 'L' : 'L' + (k + 1));

function FaceUnit({ d, sub, dead, ty, icu, mini = false, n, pole }: FaceProps & { n: number; pole?: string }) {
  const w = n * MW;
  const H = mini ? MINI_H : LIVE_H;
  const th = mini ? 9 : 18;
  const cx = w / 2;
  const lw = n > 1 ? w - 14 : 9;
  const rcd = d.kind === 'uzo' || d.kind === 'rcd';
  const special = relay(d);
  const ly = mini ? 18.4 : 26.6;
  const well = mini ? { y: 21, h: 13.4 } : { y: 33.4, h: 21 };
  const lvh = well.h / 2 - 1;
  const st = d.st && d.st !== 'ok' ? ' ' + d.st : '';
  const tyW = ty ? 2.6 + ty.length * 2.8 : 0;
  const tight = n === 1 && !!d.ph;
  const boxW = tight ? 10.2 : 12.4;
  const boxX = !icu ? null : (!sub ? (tight ? w - 6.1 : cx) : (n > 1 ? w - 8.4 : null));
  const phW = d.ph === '3' ? 7.4 : (tight ? 5.4 : 6.4);
  const phX = tight ? 1 : 1.8;
  const long = d.label.length > 3;
  return (
    <>
      <rect className="f-body" x={0.2} y={0} width={w - 0.4} height={H} rx={1.6} />
      <rect className="f-hi" x={0.9} y={1} width={0.8} height={H - 2} rx={0.4} />
      <rect className="f-shade" x={w - 2} y={0.6} width={1.6} height={H - 1.2} rx={0.6} />
      <Terminals n={n} y={0} h={th} mini={mini} />
      <Terminals n={n} y={H - th} h={th} mini={mini} />
      <rect className="f-drop" x={0.6} y={H - th} width={w - 1.2} height={mini ? 1 : 2.4} />
      <rect className="f-face" x={0.4} y={th} width={w - 0.8} height={H - th * 2} rx={1.1} />
      <path className="f-bev" d={'M1.4 ' + (th + 0.6) + 'H' + (w - 1.4)} />
      <rect className="f-shade" x={0.5} y={H - th - 3} width={w - 1} height={3} />
      <text className="f-lb" x={!mini && rcd && ty && n > 1 ? cx + 0.6 : cx} y={ly} textAnchor="middle" fontSize={mini ? (n > 1 || d.label.length < 3 ? 9 : 7.4) : (n > 1 ? (rcd && n < 3 ? 6 : 7) : (long ? 5.4 : 6.8))}>{d.label}</text>
      {special === 'lcd' && !mini && (
        <>
          <rect className="f-lcd" x={cx - Math.min(13, w / 2 - 2.5)} y={well.y - 2} width={Math.min(26, w - 5)} height={11} rx={1.2} />
          <text className={'f-lcdt' + (dead ? ' off' : '')} x={cx} y={well.y + 6} textAnchor="middle" fontSize={7}>{dead ? '- - -' : (d.kind === 'prio' ? 'I' : 'U')}</text>
          <circle className="f-knob" cx={cx - 5} cy={well.y + 14.6} r={2.6} />
          <circle className="f-knob" cx={cx + 5} cy={well.y + 14.6} r={2.6} />
        </>
      )}
      {special === 'spd' && !mini && Array.from({ length: n }, (_, k) => (
        <g key={k}>
          <rect className="f-cart" x={k * MW + 2.4} y={well.y - 3} width={MW - 4.8} height={well.h + 5} rx={1.4} />
          <rect className={'f-flag' + (dead ? ' off' : '')} x={k * MW + 5.4} y={well.y + 1} width={MW - 10.8} height={5} rx={0.8} />
          <text className="f-cartt" x={k * MW + MW / 2} y={well.y + 15.4} textAnchor="middle" fontSize={5}>{spdPole(n, k)}</text>
        </g>
      ))}
      {special === 'km' && !mini && (
        <>
          <rect className="f-well" x={cx - 7} y={well.y} width={14} height={10} rx={1.2} />
          <rect className={'f-flag' + (dead ? ' off' : ' km')} x={cx - 5.2} y={well.y + 1.8} width={10.4} height={6.4} rx={0.8} />
          <text className="f-sb" x={cx} y={well.y + 17} textAnchor="middle" fontSize={3.8}>A1 · A2</text>
        </>
      )}
      {(!special || mini) && (
        <>
          {!mini && <rect className={'f-st' + (dead ? ' off' : '')} x={cx - 3.4} y={29.2} width={6.8} height={2.4} rx={0.7} />}
          <rect className="f-well" x={cx - lw / 2 - 1.3} y={well.y} width={lw + 2.6} height={well.h} rx={1.6} />
          <g className="f-lvg">
            <rect className={'f-lv' + st} x={cx - lw / 2} y={well.y + 0.9} width={lw} height={lvh} rx={1.3} />
            <rect className="f-lvhi" x={cx - lw / 2 + 0.8} y={well.y + 1.5} width={lw - 1.6} height={mini ? 1.4 : 2} rx={0.7} />
            {!mini && [4.6, 6.4, 8.2].map(o => <path key={o} className="f-grip" d={'M' + (cx - lw / 2 + 1.4) + ' ' + (well.y + o) + 'H' + (cx + lw / 2 - 1.4)} />)}
          </g>
        </>
      )}
      {!mini && pole && <text className="f-sb" x={cx} y={H - th - 2.6} textAnchor="middle" fontSize={4.4}>{pole}</text>}
      {!mini && !pole && sub && <text className="f-sb" x={boxX === null ? cx : (boxX - 6.2 + (d.ph ? phX + phW : 2)) / 2} y={H - th - 2.8} textAnchor="middle" fontSize={4.4}>{sub}</text>}
      {!mini && icu && boxX !== null ? (
        <>
          <rect className="f-box" x={boxX - boxW / 2} y={H - th - 7.2} width={boxW} height={5} rx={0.4} />
          <text className="f-sb" x={boxX} y={H - th - 3.4} textAnchor="middle" fontSize={3.4}>{Math.round(icu * 1000)}</text>
        </>
      ) : null}
      {!mini && rcd && (
        <>
          <rect className="f-test" x={w - 8.4} y={th + 2.4} width={6.4} height={6.6} rx={1.1} />
          <text className="f-tt" x={w - 5.2} y={th + 7.3} textAnchor="middle" fontSize={4.6}>Т</text>
        </>
      )}
      {!mini && ty && (
        <>
          <rect className="f-ty" x={2} y={th + 2.6} width={tyW} height={6} rx={0.6} />
          <text className="f-tyt" x={2 + tyW / 2} y={th + 7} textAnchor="middle" fontSize={4}>{ty}</text>
        </>
      )}
      {d.arc && (
        <>
          <rect className="f-arc" x={w - 9} y={H - th - 7.8} width={7} height={5.2} rx={0.8} />
          <text className="f-arct" x={w - 5.5} y={H - th - 4} textAnchor="middle" fontSize={3.4}>ДП</text>
        </>
      )}
      {!mini && d.ph && (
        <>
          <rect className={'f-ph p-' + d.ph} x={phX} y={H - th - 7.2} width={phW} height={5} rx={0.8} />
          <text className="f-pht" x={phX + phW / 2} y={H - th - 3.5} textAnchor="middle" fontSize={3.4}>{d.ph === '3' ? '3Ф' : d.ph}</text>
        </>
      )}
      <rect className="f-edge" x={0.25} y={0.25} width={w - 0.5} height={H - 0.5} rx={1.6} />
    </>
  );
}

export function FaceArt(p: FaceProps) {
  const n = Math.max(1, p.d.mod);
  const units = p.mini ? 1 : unitsOf(p.d);
  if (units === 1) return <FaceUnit {...p} n={n} />;
  return Array.from({ length: units }, (_, k) => <g key={k} transform={'translate(' + k * (n / units) * MW + ' 0)'}><FaceUnit {...p} n={n / units} pole={'L' + (k + 1)} /></g>);
}

export const DevFace = memo(function DevFace(p: FaceProps) {
  return (
    <svg className={'face k-' + p.d.kind + (p.dead ? ' dead' : '')} viewBox={'0 0 ' + Math.max(1, p.d.mod) * MW + ' ' + (p.mini ? MINI_H : LIVE_H)} preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
      <FaceArt {...p} />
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
