import type { ReactNode } from 'react';
import type { LineType } from '../../core/types';
import type { PlanGap } from '../../core/planpoints';
import type { RoomView, WallCut, WallMark, WallView } from '../../core/wallview';
import { spread, stagger, wallName } from '../../core/wallview';
import { GAP_NAME } from '../../core/roomplan';
import { NB, fmt } from '../../core/format';
import { GapShapes, MARK_NAME } from './PlanArt';

export const LEFT = 44;
export const RIGHT = 18;
const TOP = 18;
const ROW = 15;
const ROWS = 3;
const FOOT = ROW * ROWS + 12;
const DIGITS = 32;
const MIN_SCALE = 0.07;
const DOOR_H = 2100;
const WIN_LOW = 900;
const WIN_H = 1400;

export const cm = (mm: number): string => fmt(mm / 10, 0);

export const markName = (m: WallMark): string => m.k === 'panel' ? 'Щиток' : m.k === 'box' ? 'Коробка' : (m.t ?? MARK_NAME[m.k]) + (m.n > 1 ? ' ×' + m.n : '');

export const wallTitle = (w: WallView): string => 'Стена ' + w.no + ', ' + wallName(w) + ', ' + fmt(w.len / 1000, 2) + NB + 'м';

export interface WallFrame {
  w: number;
  h: number;
  s: number;
  low: number;
  x: (mm: number) => number;
  y: (mm: number) => number;
}

const uniq = (all: number[]): number[] => all.sort((a, b) => a - b).filter((v, i) => !i || v - all[i - 1] >= 10);
const stopsOf = (v: WallView): number[] => uniq([0, ...v.marks.map(m => m.x), v.len]);

export function wallFrame(v: WallView, w: number, h: number, scroll = false): WallFrame {
  const fit = Math.min((w - LEFT - RIGHT) / v.len, (h - TOP - FOOT) / v.ceil);
  const s = Math.max(fit, scroll ? MIN_SCALE : 0.001);
  const wide = Math.max(w, LEFT + v.len * s + RIGHT);
  const tall = Math.max(h, TOP + v.ceil * s + FOOT);
  const x0 = LEFT + (wide - LEFT - RIGHT - v.len * s) / 2;
  const y0 = TOP + (tall - TOP - FOOT - v.ceil * s) / 2;
  const x = (mm: number): number => x0 + mm * s;
  const y = (mm: number): number => y0 + (v.ceil - mm) * s;
  return { w: wide, h: tall, s, x, y, low: y(0) + 22 + Math.max(...stagger(stopsOf(v).map(x), DIGITS, ROWS)) * ROW };
}

export function WallArt({ v, f, on, typeOf, children }: { v: WallView; f: WallFrame; on?: string; typeOf: (line: string) => LineType | undefined; children?: ReactNode }) {
  const { x, y } = f;
  const xs = stopsOf(v);
  const rows = stagger(xs.map(x), DIGITS, ROWS);
  const hs = uniq([0, ...v.marks.map(m => m.h), v.ceil]);
  const at = spread(hs.map(h => -y(h)), 13);
  const sel = v.marks.find(m => m.id === on);
  return (
    <svg className="wd-svg" viewBox={'0 0 ' + f.w + ' ' + f.h} aria-hidden="true">
      <rect className="wd-wall" x={x(0)} y={y(v.ceil)} width={v.len * f.s} height={v.ceil * f.s} />
      {v.gaps.map(g => {
        const low = g.k === 'door' ? 0 : Math.min(WIN_LOW, v.ceil / 2);
        const top = Math.min(v.ceil, g.k === 'door' ? DOOR_H : WIN_LOW + WIN_H);
        return (
          <g key={g.id}>
            <rect className="wd-hole" x={x(g.x)} y={y(top)} width={g.w * f.s} height={(top - low) * f.s} />
            {g.w * f.s > 64 && <text className="wd-t" x={x(g.x + g.w / 2)} y={(y(top) + y(low)) / 2 + 4} textAnchor="middle">{GAP_NAME[g.k] + ' ' + cm(g.w)}</text>}
          </g>
        );
      })}
      {v.marks.map(m => <path key={m.id} className="wd-lead" d={`M${x(m.x)} ${y(m.h)}V${y(0)}`} />)}
      {v.cuts.map((c, i) => (
        <g key={i} className="wd-cut" data-t={c.lines.length === 1 ? typeOf(c.lines[0]) : undefined}>
          <path d={`M${x(c.x1)} ${y(c.h1)}L${x(c.x2)} ${y(c.h2)}`} />
          {c.n > 1 && (c.x1 === c.x2
            ? <text x={x(c.x1) + 6} y={(y(c.h1) + y(c.h2)) / 2}>×{c.n}</text>
            : <text x={(x(c.x1) + x(c.x2)) / 2} y={y(c.h1) - 6} textAnchor="middle">×{c.n}</text>)}
        </g>
      ))}
      <path className="wd-floor" d={`M${x(0)} ${y(0)}H${x(v.len)}`} />
      {xs.map((mm, i) => (
        <g key={mm}>
          <path className="wd-tick" d={`M${x(mm)} ${y(0)}V${y(0) + 5 + rows[i] * ROW}`} />
          <text className="wd-n" x={x(mm)} y={y(0) + 16 + rows[i] * ROW} textAnchor="middle">{cm(mm)}</text>
        </g>
      ))}
      {hs.map((mm, i) => (
        <g key={mm}>
          <path className="wd-tick" d={`M${x(0)} ${y(mm)}L${x(0) - 8} ${-at[i]}`} />
          <text className="wd-n" x={x(0) - 11} y={-at[i] + 4} textAnchor="end">{cm(mm)}</text>
        </g>
      ))}
      {sel && <path className="wd-guide" d={`M${x(0)} ${y(sel.h)}H${x(sel.x)}V${y(0)}`} />}
      {children}
    </svg>
  );
}

export function RoomMini({ r, gaps, on, w = 168, h = 120 }: { r: RoomView; gaps: PlanGap[]; on?: number; w?: number; h?: number }) {
  const px = r.at.filter((_v, i) => i % 2 === 0);
  const py = r.at.filter((_v, i) => i % 2 === 1);
  const [x0, y0] = [Math.min(...px), Math.min(...py)];
  const pad = 8;
  const s = Math.min((w - pad * 2) / (Math.max(...px) - x0 || 1), (h - pad * 2) / (Math.max(...py) - y0 || 1));
  const put = (x: number, y: number): [number, number] => [pad + (x - x0) * s, pad + (y - y0) * s];
  const ends = (v: WallView): string => {
    const { x, y, ux, uy, len } = v.edge;
    return 'M' + put(x, y).join(' ') + 'L' + put(x + ux * len, y + uy * len).join(' ');
  };
  return (
    <svg className="wd-mini" width={pad * 2 + (Math.max(...px) - x0) * s} height={pad * 2 + (Math.max(...py) - y0) * s} aria-hidden="true">
      {r.walls.map(v => <path key={v.no} className={'wd-mini-w' + (v.no === on ? ' on' : '')} d={ends(v)} />)}
      <g transform={`translate(${pad - x0 * s} ${pad - y0 * s}) scale(${s})`}><GapShapes gaps={gaps} /></g>
      {r.walls.map(v => {
        const e = v.edge;
        const [x, y] = put(e.x + (e.ux * e.len) / 2, e.y + (e.uy * e.len) / 2);
        return <text key={v.no} className={v.no === on ? 'on' : undefined} x={x - e.nx * 12} y={y - e.ny * 12 + 4} textAnchor="middle">{v.no}</text>;
      })}
    </svg>
  );
}

const AT = { door: 'дверь', win: 'окно' } as const;

export function cutTexts(v: WallView, nos: Map<string, string>): { text: string; over?: true }[] {
  const plain = v.cuts.filter(c => c.x1 === c.x2 && c.n === 1 && !c.over);
  const single = [v.ceil, 0].flatMap(from => {
    const xs = plain.filter(c => c.h1 === from).map(c => cm(c.x1));
    return xs.length ? [{ text: 'К точкам ' + (from ? 'от потолка' : 'от пола') + ', по одному кабелю: ' + xs.join(', ') + NB + 'см от левого угла' }] : [];
  });
  return [...v.cuts.filter(c => !plain.includes(c)).map(c => ({ text: cutText(c, nos), ...(c.over ? { over: true as const } : {}) })), ...single];
}

function cutText(c: WallCut, nos: Map<string, string>): string {
  const cables = c.n > 1 ? c.n + NB + 'каб.' : '1' + NB + 'кабель';
  const who = (c.lines.length > 1 ? 'группы ' : 'группа ') + c.lines.map(l => nos.get(l) ?? '').join(', ');
  const where = c.x1 !== c.x2 ? 'Под потолком от ' + cm(c.x1) + ' до ' + cm(c.x2) + NB + 'см'
    : cm(c.x1) + NB + 'см от левого угла, ' + (c.h1 ? 'от потолка до ' + cm(c.h2) + NB + 'см' : 'от пола до ' + cm(c.h2) + NB + 'см');
  return where + ': ' + cables + ', ' + who + (c.over ? '. Проходит через ' + AT[c.over] + ', выберите другое место' : '');
}

export function WallTable({ v, nos, on }: { v: WallView; nos: Map<string, string>; on?: string }) {
  return (
    <table className="wd-table">
      <thead><tr><th scope="col">Группа</th><th scope="col">Что</th><th scope="col" className="r">Слева</th><th scope="col" className="r">Справа</th><th scope="col" className="r">От пола</th></tr></thead>
      <tbody>
        {v.marks.map(m => (
          <tr key={m.id} className={m.id === on ? 'on' : undefined}>
            <td className="nw">{nos.get(m.line) ?? ''}</td>
            <td>{markName(m)}</td>
            <td className="r">{cm(m.x)}</td>
            <td className="r">{cm(v.len - m.x)}</td>
            <td className="r">{cm(m.h)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
