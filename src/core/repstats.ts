import type { Calc, LineType, Status } from './types';
import { allRows, numbered } from './boards';

export interface GroupBar {
  id: string;
  no: string;
  name: string;
  zone: string;
  type: LineType;
  I: number;
  In: number;
  load: number;
  drop: number;
  limit: number;
  dropUse: number;
  status: Status;
}

export type BarSort = 'no' | 'load' | 'drop';

export interface Share {
  key: string;
  label: string;
  w: number;
  part: number;
}

export const NO_ZONE = 'Без помещения';
export const OTHER = 'Другие';

export function groupBars(a: Calc): GroupBar[] {
  const out: GroupBar[] = [];
  numbered(a).forEach(({ x, no }) => {
    const r = x.r;
    if (r.empty || !r.In) return;
    out.push({
      id: x.l.id,
      no,
      name: x.l.name,
      zone: x.l.zone?.trim() ?? '',
      type: x.l.type,
      I: r.I,
      In: r.In,
      load: r.load,
      drop: r.drop,
      limit: r.limit,
      dropUse: r.limit > 0 ? r.drop / r.limit : 0,
      status: r.status
    });
  });
  return out;
}

export function sortBars(bars: GroupBar[], by: BarSort): GroupBar[] {
  if (by === 'no') return bars;
  const key = by === 'load' ? (b: GroupBar) => b.load : (b: GroupBar) => b.dropUse;
  return [...bars].sort((x, y) => key(y) - key(x));
}

const shares = (pairs: [string, string, number][], max: number): Share[] => {
  const sum = pairs.reduce((s, p) => s + p[2], 0);
  const list = pairs.filter(p => p[2] > 0).sort((x, y) => y[2] - x[2]);
  const head = list.length > max ? list.slice(0, max - 1) : list;
  const tail = list.slice(head.length);
  const rows: [string, string, number][] = tail.length ? [...head, [OTHER, OTHER, tail.reduce((s, p) => s + p[2], 0)]] : head;
  return rows.map(([key, label, w]) => ({ key, label, w, part: sum > 0 ? w / sum : 0 }));
};

export function roomShares(a: Calc, max = 6): Share[] {
  const by = new Map<string, [string, number]>();
  for (const x of allRows(a)) {
    if (x.r.empty || x.l.feed) continue;
    const label = x.l.zone?.trim() || NO_ZONE;
    const k = label.toLowerCase();
    const cur = by.get(k);
    by.set(k, [cur?.[0] ?? label, (cur?.[1] ?? 0) + x.r.pInst]);
  }
  return shares([...by.entries()].map(([k, [label, w]]) => [k, label, w]), max);
}

export function typeShares(a: Calc): Share[] {
  const w: Record<LineType, number> = { light: 0, socket: 0, power: 0 };
  for (const x of allRows(a)) if (!x.r.empty && !x.l.feed) w[x.l.type] += x.r.pInst;
  return shares((Object.keys(w) as LineType[]).map(k => [k, k, w[k]]), 3);
}

export interface InputUse {
  kw: number;
  alloc: number;
  pUse: number;
  i: number;
  inIn: number | null;
  iUse: number | null;
  phases: [string, number, number][] | null;
}

export function inputUse(a: Calc): InputUse {
  const kw = a.P / 1000;
  const alloc = a.c.alloc;
  const lim = a.inIn;
  const ph = a.phases;
  return {
    kw,
    alloc,
    pUse: alloc > 0 ? kw / alloc : 0,
    i: a.Itot,
    inIn: lim,
    iUse: lim ? a.Itot / lim : null,
    phases: ph ? (['L1', 'L2', 'L3'] as const).map(k => [k, ph[k], lim ? ph[k] / lim : 0] as [string, number, number]) : null
  };
}
