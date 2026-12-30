import type { Word } from './panelsight';
import type { Part, PartDev } from './partdata';
import { DEV_IN, DEV_MODS } from './partdata';
import { addDev, patchDev } from './partedit';

export type SeenDev = Pick<PartDev, 'kind' | 'In' | 'curve' | 'ma' | 'mod'> & { x: number; y: number };

interface Seed {
  x: number;
  y: number;
  left: number;
  h: number;
  In?: number;
  curve?: 'B' | 'C' | 'D';
  ma?: number;
}

const LOOKALIKE: Record<string, string> = { А: 'A', В: 'B', С: 'C', Д: 'D', М: 'M', О: 'O', м: 'm', а: 'a', с: 'C', в: 'B' };
const LEAKS = [10, 30, 100, 300];
const RATED_MAX = 125;
const SAME = 3.5;
const ROW = 8;
const REACH = 10;
const LONE = 5;
const AFTER = 12;
const BESIDE = 7;
const WIDE = [7.7, 15.5, 22];
const INPUT_MIN = 25;

const plain = (t: string): string => t.replace(/[А-я]/g, c => LOOKALIKE[c] ?? c).replace(/(?<=\d ?)[Oo]/g, '0');
const middle = (v: number[]): number => [...v].sort((a, b) => a - b)[v.length >> 1];
const inRow = (n: number): number | undefined => (DEV_IN.includes(n) ? n : undefined);

function leakOf(t: string): number | undefined {
  const milli = /(\d{2,3})\s*m\s?a/i.exec(t);
  const amps = /(?<!\d)0[.,](01|03|1|3)\s?[A4]/.exec(t);
  const ma = milli ? +milli[1] : amps ? Math.round(+('0.' + amps[1]) * 1000) : 0;
  return LEAKS.includes(ma) ? ma : undefined;
}

function ratingOf(t: string): Pick<Seed, 'In' | 'curve'> | undefined {
  const ce = /^\W*([BCD])([\dOIl]{1,3})CE?$/.exec(t);
  const c = ce
    ? [t, ce[1], ce[2].replace(/O/g, '0').replace(/[Il]/g, '1')]
    : (/^\W*([BCD])\s?(1\s\d|\d{1,3})(?![\dA-Za-z-])/.exec(t) ?? /^[^a-z]*\s([BCD])\s?(\d{1,3})\s?A?$/.exec(t));
  if (c) {
    const n = +c[2].replace(/\s/, '');
    if (n > 0 && n <= RATED_MAX) return { curve: c[1] as 'B' | 'C' | 'D', In: inRow(n) };
  }
  const a = /(?<![\d.,A-Za-z])(\d{2,3})[\s.]?A(?![a-z])/.exec(t);
  const In = a && inRow(+a[1]);
  return In ? { In } : undefined;
}

const isTerminal = (t: string): boolean => /^\W*C[12](\s?C[12])?\W*$/.test(t);
const isMark = (t: string): boolean => /^\W*2\d\d\/4\d\d/.test(t) || /^(4500|6000|10000)$/.test(t.trim());

function joined(seeds: Seed[], gap: number): Seed[] {
  const out: Seed[] = [];
  for (const s of [...seeds].sort((a, b) => a.x - b.x)) {
    const q = out[out.length - 1];
    if (!q || s.x - q.x >= gap) {
      out.push({ ...s });
      continue;
    }
    if (s.curve && (!q.curve || (!q.In && s.In))) Object.assign(q, { x: s.x, y: s.y, left: s.left, curve: s.curve, In: s.In ?? q.In });
    else {
      q.In ??= s.In;
      q.ma ??= s.ma;
    }
  }
  return out;
}

function rowsOf(seeds: Seed[], h: number): Seed[][] {
  const rows: Seed[][] = [];
  let y = -Infinity;
  for (const s of [...seeds].sort((a, b) => a.y - b.y)) {
    if (s.y - y > ROW * h) rows.push([]);
    rows[rows.length - 1].push(s);
    y = s.y;
  }
  return rows;
}

function unread(row: Seed[], marks: Seed[], h: number): Seed[] {
  const steps = row.slice(1).map((s, i) => s.x - row[i].x);
  const near = Math.max(4 * h, 0.75 * Math.min(...steps));
  const y = middle(row.map(s => s.y));
  const free = marks.filter(m => Math.abs(m.y - y) < ROW * h && row.every(s => Math.abs(s.x - m.x) >= (s.ma ? Math.max(near, BESIDE * h) : near)));
  return row.length > 1 ? joined(free, SAME * h) : [];
}

function leaksTo(row: Seed[], leaks: Seed[], h: number): void {
  const lone: Seed[] = [];
  for (const l of leaks) {
    const level = row.filter(s => Math.abs(s.y - l.y) < REACH * h);
    const close = level.filter(s => Math.abs(s.x - l.x) < REACH * h);
    const before = level.filter(s => s.left <= l.left + 2 * h && l.x - s.x < AFTER * h);
    const own = before.length
      ? before.reduce((a, b) => (b.x > a.x ? b : a))
      : close.sort((a, b) => Math.abs(a.x - l.x) - Math.abs(b.x - l.x))[0];
    if (own) own.ma ??= l.ma;
    else if (row.some(s => Math.abs(s.y - l.y) < ROW * h)) lone.push(l);
  }
  row.push(...joined(lone, SAME * h).filter(l => !row.some(s => s.ma && Math.abs(s.x - l.x) < LONE * h)));
  row.sort((a, b) => a.x - b.x);
}

function rowDevs(row: Seed[], h: number): (SeenDev & { edge: boolean; wide: number })[] {
  const wides = row.slice(1).map((s, i) => 1 + WIDE.filter(k => s.x - row[i].x > k * h).length);
  const usual = wides.length > 1 ? Math.min(...wides) : 0;
  return row.map((s, i) => {
    const kind = s.ma ? (s.curve ? 'rcbo' : 'rcd') : 'mcb';
    const wide = wides[i] ?? 0;
    const mod = kind === 'mcb' ? wide || usual || DEV_MODS.mcb : wide === 4 ? 4 : DEV_MODS[kind];
    return {
      kind,
      ...(s.In ? { In: s.In } : {}),
      ...(s.curve ? { curve: s.curve } : {}),
      ...(s.ma ? { ma: s.ma } : {}),
      mod,
      x: s.x,
      y: s.y,
      edge: i === 0 || i === row.length - 1,
      wide
    };
  });
}

export function devsOf(words: readonly Word[]): SeenDev[] {
  const rated: Seed[] = [];
  const leaks: Seed[] = [];
  const marks: Seed[] = [];
  const texts = words.map(w => plain(w.t));
  const terminals = texts.some(t => /C1\b/.test(t) && isTerminal(t)) && texts.some(t => /C2\b/.test(t) && isTerminal(t));
  for (const [i, w] of words.entries()) {
    const t = texts[i];
    const at = { x: w.x, y: w.y, left: w.x - w.w / 2, h: w.h };
    const ma = leakOf(t);
    const r = terminals && isTerminal(t) ? undefined : ratingOf(t);
    if (r) rated.push({ ...at, ...r });
    if (ma) leaks.push({ ...at, ma });
    if (isMark(t)) marks.push(at);
  }
  const base = rated.length ? rated : leaks;
  if (!base.length) return [];
  const h = middle(base.map(s => s.h));
  const found = rowsOf(base, h).flatMap(r => {
    const row = joined(r, SAME * h);
    if (rated.length) leaksTo(row, leaks, h);
    else row.forEach(s => (s.ma = leaks.find(l => Math.abs(l.x - s.x) < 1 && Math.abs(l.y - s.y) < 1)?.ma));
    row.push(...unread(row, marks, h));
    row.sort((a, b) => a.x - b.x);
    return rowDevs(row, h);
  });
  const mcbs = found.filter(d => d.kind === 'mcb' && d.In);
  const top = Math.max(0, ...mcbs.map(d => d.In!));
  const inputs = mcbs.filter(d => d.In === top);
  const input = mcbs.length > 1 && inputs.length === 1 && top >= INPUT_MIN && inputs[0].edge && inputs[0].wide !== 1 ? inputs[0] : undefined;
  return found.map(d => {
    const { edge, wide, ...dev } = d;
    return edge && d === input ? { ...dev, kind: 'in', mod: wide || DEV_MODS.in } : dev;
  });
}

export function addSeen(p: Part, seen: readonly SeenDev[]): Part {
  return seen.reduce((q, { kind, In, curve, ma, mod }) => {
    const v = { kind, In, curve, ma, mod };
    const own = kind === 'in' ? q.devs.find(d => d.kind === 'in') : undefined;
    if (!own) return addDev(q, v);
    return own.In === undefined && In !== undefined ? patchDev(q, own.id, { In, curve, mod }) : q;
  }, p);
}
