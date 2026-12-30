import { memo } from 'react';
import type { Device } from '../core/types';
import type { Mark } from '../core/panelcard';
import { DevFace, MW } from './DevFace';
import '../styles/devmark.css';

const SHAPE = {
  bad: 'M-2.1-5H2.1L5-2.1V2.1L2.1 5H-2.1L-5 2.1V-2.1Z',
  warn: 'M0-5.2 5.6 4.6H-5.6Z',
  tip: 'M0-4.8A4.8 4.8 0 1 1 0 4.8 4.8 4.8 0 1 1 0-4.8Z'
} as const;

export function MarkGlyph({ mark, x, y }: { mark: NonNullable<Mark>; x: number; y: number }) {
  return (
    <g className={'dv-m m-' + mark} transform={'translate(' + x + ' ' + y + ')'}>
      <path className="dv-m-b" d={SHAPE[mark]} />
      <path className="dv-m-i" d={mark === 'tip' ? 'M0-.8V2.6' : mark === 'warn' ? 'M0-2V1' : 'M0-2.8V.6'} />
      <circle className="dv-m-d" cy={mark === 'tip' ? -2.6 : mark === 'warn' ? 2.9 : 2.7} r={0.75} />
    </g>
  );
}

export const markAt = (mod: number): { x: number; y: number } => ({ x: Math.max(1, mod) * MW - 6.4, y: 6.6 });

export const MarkedFace = memo(function MarkedFace({ mark, ...p }: { d: Device; sub: string; dead: boolean; ty?: string; icu?: number | null; mark: Mark }) {
  return <DevFace {...p} badge={mark ? <MarkGlyph mark={mark} {...markAt(p.d.mod)} /> : undefined} />;
});
