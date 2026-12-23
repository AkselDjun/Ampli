import { numbered } from './boards';
import { appBr, appW, has } from './calc';
import { plural, pn } from './format';
import { cableName } from './protection';
import type { Calc } from './types';

export interface Piece {
  no: string;
  name: string;
  m: number;
}

export interface CableCuts {
  cable: string;
  pieces: Piece[];
}

export interface Coil {
  cuts: Piece[];
  left: number;
  size: number;
  part: boolean;
}

export interface CoilPlan {
  coils: Coil[];
  over: Piece[];
}

export const COIL_SIZES = [50, 100, 200] as const;
export const CUT_SPARE = 0.1;
export const PART_SHARE = 0.5;

const withSpare = (m: number): number => Math.ceil(Math.round(m * (1 + CUT_SPARE) * 100) / 100);

export function cutPieces(a: Calc): CableCuts[] {
  const by = new Map<string, Piece[]>();
  numbered(a).forEach(({ x: { l, r }, doc: no }) => {
    if (r.empty || !r.In || !r.S || has(l, 'cab')) return;
    const name = l.name.trim() || 'Без названия';
    const list: Piece[] = [];
    const main = Math.max(0, pn(l.len, 0));
    if (main > 0) list.push({ no, name, m: withSpare(main) });
    l.byPlan?.br.forEach((m, i) => { if (m > 0) list.push({ no, name: name + ', отвод ' + (i + 1), m: withSpare(m) }); });
    if (!l.byPlan) l.apps.filter(x => appW(x) > 0 && appBr(x) > 0).forEach(x => {
      const n = Math.max(1, Math.round(pn(x.n, 1)));
      const cut = { no, name: name + ', отвод: ' + (x.name.trim() || 'прибор'), m: withSpare(appBr(x)) };
      for (let i = 0; i < n; i++) list.push({ ...cut });
    });
    if (!list.length) return;
    const k = cableName(r);
    by.set(k, [...(by.get(k) ?? []), ...list]);
  });
  return [...by].map(([cable, pieces]) => ({ cable, pieces }));
}

export function coilPlan(pieces: Piece[], size: number): CoilPlan {
  const coils: { cuts: Piece[]; left: number }[] = [];
  const over: Piece[] = [];
  [...pieces].sort((p, q) => q.m - p.m).forEach(p => {
    if (p.m > size) {
      over.push(p);
      return;
    }
    const c = coils.find(x => x.left >= p.m);
    if (c) {
      c.cuts.push(p);
      c.left -= p.m;
    } else coils.push({ cuts: [p], left: size - p.m });
  });
  return {
    coils: coils.map(c => {
      const used = size - c.left;
      const part = used <= size * PART_SHARE;
      return { cuts: c.cuts, part, size: part ? used : size, left: part ? 0 : c.left };
    }),
    over
  };
}

export function sameCuts(cuts: Piece[]): (Piece & { n: number })[] {
  const out: (Piece & { n: number })[] = [];
  cuts.forEach(p => {
    const x = out.find(y => y.no === p.no && y.name === p.name && y.m === p.m);
    if (x) x.n++;
    else out.push({ ...p, n: 1 });
  });
  return out;
}

export const cutLen = (p: { n: number; m: number }): string => (p.n > 1 ? p.n + ' × ' : '') + p.m + ' м';

export const coilTitle = (c: Coil, i: number): string => (c.part ? 'Отрез ' + c.size + ' м' : 'Бухта ' + (i + 1));

export function coilCount({ coils }: CoilPlan, size: number): string {
  if (!coils.length) return 'Нужна бухта длиннее ' + size + ' м';
  const n = coils.filter(c => !c.part).length;
  const parts = coils.filter(c => c.part).map(c => 'отрез ' + c.size + ' м');
  const s = [...(n ? [n + ' ' + plural(n, ['бухта', 'бухты', 'бухт']) + ' по ' + size + ' м'] : []), ...parts].join(' и ');
  return s[0].toUpperCase() + s.slice(1);
}

export function coilText(list: CableCuts[], size: number): string {
  const cuts = (list: Piece[]): string => sameCuts(list).map(p => p.no + ' ' + p.name + ' ' + cutLen(p)).join(', ');
  return list.map(({ cable, pieces }) => {
    const plan = coilPlan(pieces, size);
    return [
      cable + ': ' + coilCount(plan, size),
      ...plan.coils.map((c, i) => coilTitle(c, i) + ': ' + cuts(c.cuts) + (c.part ? '' : '. Остаток ' + c.left + ' м')),
      ...(plan.over.length ? ['Длиннее бухты: ' + cuts(plan.over)] : [])
    ].join('\n');
  }).join('\n\n');
}
