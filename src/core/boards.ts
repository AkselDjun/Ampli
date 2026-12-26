import type { Board, Calc, Cfg, Line, Project, Row } from './types';
import { isBox } from './norms';
import { normUzoSet } from './devset';
import { groupNo, pn } from './format';

export const MAIN_PANEL = 'Главный щиток';
export const FEED_DROP_MAX = 2;
export const FEED_LEN = 20;
export const FEED_NAMES = ['Баня', 'Гараж', 'Второй этаж', 'Летняя кухня', 'Мастерская'];

export function normBoard(v: unknown): Board | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = v as Partial<Record<keyof Board, unknown>>;
  const ko = o.ko === undefined || o.ko === '' ? NaN : pn(o.ko as string | number, NaN);
  const uzoSet = normUzoSet(o.uzoSet);
  return {
    ...(o.prot === 'rcd' || o.prot === 'rcbo' ? { prot: o.prot } : {}),
    ...(Number.isFinite(ko) ? { ko: Math.min(1, Math.max(0.3, ko)) } : {}),
    ...(isBox(o.box) ? { box: o.box } : {}),
    ...(o.vr === true ? { vr: true } : {}),
    ...(o.spd === true ? { spd: true } : {}),
    ...(o.away === true ? { away: true } : {}),
    ...(o.haveBox === true ? { haveBox: true } : {}),
    ...(o.haveIn === true ? { haveIn: true } : {}),
    ...(uzoSet ? { uzoSet } : {})
  };
}

const feeds = (lines: Line[]): Set<string> => new Set(lines.filter(l => l.feed && !l.board).map(l => l.id));

export const hasBoards = (lines: Line[]): boolean => lines.some(l => l.feed);

export function mainLines(lines: Line[]): Line[] {
  const ids = feeds(lines);
  return ids.size ? lines.filter(l => !l.board || !ids.has(l.board)) : lines;
}

export const boardLines = (lines: Line[], id: string): Line[] => (id ? lines.filter(l => l.board === id && !l.feed) : mainLines(lines));

export const boardName = (l: Pick<Line, 'name'>): string => l.name.trim() || 'Подщиток';

export const feedThree = (l: Pick<Line, 'phase'>, cfg: Pick<Cfg, 'supply'>): boolean => Number(cfg.supply) === 3 && l.phase === '3';

export function boardCfg(cfg: Cfg, l: Line): Cfg {
  const b = l.feed ?? {};
  return {
    ...cfg,
    supply: feedThree(l, cfg) ? 3 : 1,
    ko: b.ko ?? 1,
    prot: b.prot ?? cfg.prot,
    box: b.box ?? cfg.box,
    vr: b.vr ? 'on' : 'off',
    spd: b.spd ? 'on' : 'off',
    haveBox: b.haveBox ? 'on' : undefined,
    haveIn: b.haveIn ? 'on' : undefined,
    uzoSet: b.uzoSet
  };
}

export interface Panel {
  id: string;
  name: string;
  p: Project;
  a: Calc;
}

export function panelView(p: Project, a: Calc, id: string): Panel {
  const s = id ? a.subs?.find(x => x.l.id === id) : undefined;
  if (s) return { id, name: boardName(s.l), p: { ...p, lines: s.a.rows.map(x => x.l), cfg: boardCfg(p.cfg, s.l), weak: undefined, floor: undefined }, a: s.a };
  return { id: '', name: MAIN_PANEL, p: a.subs ? { ...p, lines: a.rows.map(x => x.l) } : p, a };
}

export const panels = (p: Project, a: Calc): Panel[] => ['', ...(a.subs ?? []).map(s => s.l.id)].map(id => panelView(p, a, id));

export const allCalcs = (a: Calc): Calc[] => [a, ...(a.subs ?? []).map(s => s.a)];

export const allRows = (a: Calc): Calc['rows'] => (a.subs ? allCalcs(a).flatMap(x => x.rows) : a.rows);

export const panelNo = (a: Pick<Calc, 'c'>, no: string): string => (a.c.sub ? a.c.sub.name + ' ' + no : no);

export interface Numbered {
  x: Row;
  no: string;
  doc: string;
  sub?: string;
}

export const numbered = (a: Calc): Numbered[] =>
  allCalcs(a).flatMap(q => q.rows.map((x, i) => ({ x, no: panelNo(q, groupNo(i)), doc: panelNo(q, 'Г' + (i + 1)), ...(q.c.sub ? { sub: q.c.sub.name } : {}) })));

export const rowNo = (a: Calc, id: string): string => numbered(a).find(n => n.x.l.id === id)?.no ?? '';

export function rowNos(rows: readonly Pick<Row, 'l'>[], doc = false): string[] {
  const names = new Map(rows.filter(x => x.l.feed).map(x => [x.l.id, boardName(x.l)]));
  const seen = new Map<string, number>();
  return rows.map(({ l }) => {
    const b = l.board && names.has(l.board) ? l.board : '';
    const i = seen.get(b) ?? 0;
    seen.set(b, i + 1);
    return (b ? names.get(b) + ' ' : '') + (doc ? 'Г' + (i + 1) : groupNo(i));
  });
}

export const docNo = (no: string): string => no.replace(/(\d+)$/, (n: string) => 'Г' + Number(n));

export const lineNos = (lines: readonly Line[]): string[] => rowNos(lines.map(l => ({ l })));

export const boardOf = (lines: Line[], id: string | null | undefined): string => {
  const b = lines.find(l => l.id === id)?.board;
  return b && feeds(lines).has(b) ? b : '';
};
