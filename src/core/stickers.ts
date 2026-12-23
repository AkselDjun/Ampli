import type { Calc, Device } from './types';
import { ROWLEN } from './norms';
import { layout } from './calc';
import { vrContactor } from './protection';

export const MOD_MM = 17.5;

export interface StkCell {
  k: string;
  no: string;
  nm: string;
  sub: string;
  mod: number;
  rcd?: string;
  grp?: string;
}

const FIXED: Device['kind'][] = ['in', 'uzo', 'spd', 'vr', 'prio'];

export function groupRange(idx: readonly number[]): string {
  const xs = [...idx].sort((p, q) => p - q);
  const out: string[] = [];
  for (let i = 0; i < xs.length; i++) {
    let j = i;
    while (j + 1 < xs.length && xs[j + 1] === xs[j] + 1) j++;
    out.push(j > i + 1 ? 'Г' + (xs[i] + 1) + '–Г' + (xs[j] + 1) : j === i + 1 ? 'Г' + (xs[i] + 1) + ', Г' + (xs[j] + 1) : 'Г' + (xs[i] + 1));
    i = j;
  }
  return out.join(', ');
}

const rcdMarks = (a: Calc): boolean => a.uzos.length > 1 || (a.uzos.length === 1 && a.rows.some(x => !x.r.empty && !!x.r.In && x.r.uzo === null));

function cellOf(a: Calc, d: Device, marks: boolean, uzoNo: number): StkCell {
  const fixed = FIXED.includes(d.kind);
  const g = fixed ? '' : d.sub.split(' ')[0];
  const line = g ? a.rows[Number(g.slice(1)) - 1] : undefined;
  const k = fixed ? d.kind : (line?.l.type ?? 'socket');
  const nm = d.kind === 'in' ? (a.c.sub ? a.c.sub.name : a.c.house ? 'Весь дом' : 'Вся квартира')
    : d.kind === 'uzo' ? (d.zone ?? '')
      : d.kind === 'spd' ? 'Защита от перенапряжений'
        : d.kind === 'vr' ? (vrContactor(d) ? 'Отключение ввода' : 'Контроль напряжения')
          : d.kind === 'prio' ? (d.sub === 'приоритет' ? 'Приоритет нагрузки' : 'Отключение ' + d.sub)
            : (line?.l.name || '');
  const no = d.kind === 'in' ? 'Ввод'
    : d.kind === 'uzo' ? 'УЗО'
      : d.kind === 'spd' ? 'УЗИП'
        : d.kind === 'vr' ? (vrContactor(d) ? 'КМ' : 'Реле U')
          : d.kind === 'prio' ? d.label : g;
  const sub = d.label + (d.ma && d.kind !== 'mcb' ? ' ' + d.ma + 'мА' : '');
  const cell: StkCell = { k, no, nm, sub, mod: d.mod };
  if (d.kind === 'uzo') {
    const u = a.uzos[uzoNo];
    if (marks) cell.no = 'УЗО ' + (uzoNo + 1);
    if (u) cell.grp = groupRange(u.groups);
  } else if (marks && line && line.r.uzo !== null) cell.rcd = 'УЗО ' + (line.r.uzo + 1);
  return cell;
}

export function stickerRows(a: Calc): StkCell[][] {
  const rl = ROWLEN[a.size];
  const slots = layout(a.devs, rl);
  const rows: StkCell[][] = [[]];
  const marks = rcdMarks(a);
  let uzoNo = -1;
  a.devs.forEach((d, i) => {
    if (d.kind === 'uzo') uzoNo++;
    while (rows.length <= slots[i].row) rows.push([]);
    rows[slots[i].row].push(cellOf(a, d, marks, uzoNo));
  });
  return rows;
}

export type TapeCut = 'row' | 'dev';

export interface TapeLabel {
  file: string;
  cells: StkCell[];
  mm: number;
}

export const TAPE_WIDTHS = [9, 12, 15] as const;
export type TapeWidth = (typeof TAPE_WIDTHS)[number];

const safeName = (s: string): string => s.replace(/[^0-9a-zа-яё]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'x';

export function tapeLabels(rows: StkCell[][], cut: TapeCut): TapeLabel[] {
  if (cut === 'row') {
    return rows.filter(r => r.length).map((r, i) => ({ file: 'ryad-' + (i + 1) + '.png', cells: r, mm: r.reduce((s, c) => s + c.mod, 0) * MOD_MM }));
  }
  const out: TapeLabel[] = [];
  rows.forEach((r, i) => r.forEach((c, j) => {
    out.push({ file: String(out.length + 1).padStart(2, '0') + '-ryad' + (i + 1) + '-' + (j + 1) + '-' + safeName(c.no) + '.png', cells: [c], mm: c.mod * MOD_MM });
  }));
  return out;
}

export const DOTS_PER_MM = 8;

export const tapePx = (mm: number): number => Math.round(mm * DOTS_PER_MM);
