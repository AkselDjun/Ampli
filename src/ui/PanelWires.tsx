import { MW } from './DevFace';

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
