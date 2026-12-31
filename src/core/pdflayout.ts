import type { Face, TextStyle } from './pdf';
import { A4, chop, clean, widthOf, wrap } from './pdf';

export interface Run {
  t: string;
  b?: boolean;
  dim?: boolean;
}

export type Look = 'h1' | 'title' | 'h2' | 'body' | 'sub' | 'center' | 'note' | 'foot';

export interface Cell {
  t: string;
  r?: boolean;
  nw?: boolean;
  span?: number;
}

export type Piece = Run | { img: string; h: number };

export type Block =
  | { k: 'text'; runs: Run[]; look?: Look }
  | { k: 'item'; mark: string; runs: Run[]; deep: number }
  | { k: 'table'; head: Cell[][]; body: Cell[][]; foot: Cell[][] }
  | { k: 'row'; cols: Piece[][]; at: number[]; gap?: number; rule?: boolean; ends?: boolean }
  | { k: 'photo'; img: string; note: string }
  | { k: 'rule' };

export interface Pic {
  id: number;
  w: number;
  h: number;
}

export interface Canvas {
  readonly count: number;
  page: () => void;
  text: (x: number, y: number, s: string, size: number, st?: TextStyle, page?: number) => void;
  line: (x1: number, y1: number, x2: number, y2: number, ink?: number, w?: number) => void;
  fill: (x: number, y: number, w: number, h: number, ink: number) => void;
  draw: (id: number, x: number, y: number, w: number, h: number) => void;
}

export const MARGIN = 40;
const WIDE = A4.w - MARGIN * 2;
const BOTTOM = A4.h - MARGIN - 14;
const LEAD = 1.35;
const DIM = 0x5f;
const CELL = 8.5;
const PAD = 4;
const PHOTO = { w: WIDE / 2 - 8, h: 220 };

const LOOKS: Record<Look, { size: number; bold?: boolean; ink?: number; top: number; center?: boolean }> = {
  h1: { size: 17, bold: true, top: 0 },
  title: { size: 14, bold: true, top: 0, center: true },
  h2: { size: 11.5, bold: true, top: 14 },
  body: { size: 9.5, top: 5 },
  sub: { size: 10.5, ink: DIM, top: 2 },
  center: { size: 10, ink: DIM, top: 2, center: true },
  note: { size: 8, ink: DIM, top: 9 },
  foot: { size: 7.5, ink: DIM, top: 6 }
};

const UNIT = /(\d) (?=(?:А|мА|кА|В|кВт|Вт|мм²?|см|м²?|шт|мс|Ом|МОм|мод\.|%|BYN)(?![\p{L}\d]))/gu;

const tidy = (t: string, f: Face): string => clean(t, f).replace(UNIT, '$1\u00a0');

interface Word { t: string; b: boolean; dim: boolean; w: number; sp: number }

const TAIL = (BOTTOM - MARGIN) / 3;

function tailOf(reg: Face, bold: Face, rest: Block[], pics: ReadonlyMap<string, Pic>): number {
  if (!rest.some(b => b.k === 'row') || rest.some(b => b.k === 'table' || b.k === 'photo')) return 0;
  let pages = 0;
  const skip = (): void => undefined;
  const h = layout({ get count() { return pages; }, page: () => { pages += 1; }, text: skip, line: skip, fill: skip, draw: skip }, reg, bold, rest, pics) - MARGIN + LOOKS.h2.top;
  return pages === 1 && h <= TAIL ? h : 0;
}

export function layout(c: Canvas, reg: Face, bold: Face, blocks: Block[], pics: ReadonlyMap<string, Pic>): number {
  let y = MARGIN;
  c.page();
  const next = (): void => {
    c.page();
    y = MARGIN;
  };
  const need = (h: number): void => {
    if (y + h > BOTTOM && y > MARGIN) next();
  };

  const lines = (runs: readonly Run[], size: number, max: number, allBold = false): Word[][] => {
    const out: Word[][] = [];
    let cur: Word[] = [];
    let used = 0;
    let gap = false;
    for (const r of runs) {
      const b = allBold || !!r.b;
      const f = b ? bold : reg;
      const text = tidy(r.t, f);
      const words = text.split(/ +/);
      words.forEach((t, i) => {
        if (i > 0) gap = true;
        if (!t) return;
        const sp = gap && cur.length ? widthOf(f, ' ', size) : 0;
        const w = widthOf(f, t, size);
        gap = false;
        if (used + sp + w <= max) {
          cur.push({ t, b, dim: !!r.dim, w, sp });
          used += sp + w;
          return;
        }
        if (cur.length) out.push(cur);
        const parts = w > max ? chop(f, t, size, max) : [t];
        parts.forEach((p, j) => {
          cur = [{ t: p, b, dim: !!r.dim, w: widthOf(f, p, size), sp: 0 }];
          if (j < parts.length - 1) out.push(cur);
        });
        used = cur[0].w;
      });
    }
    if (cur.length) out.push(cur);
    return out;
  };
  const say = (row: readonly Word[], x: number, base: number, size: number, ink?: number): void => {
    let at = x;
    let buf = '';
    let from = x;
    row.forEach((w, i) => {
      const prev = row[i - 1];
      if (prev && (prev.b !== w.b || prev.dim !== w.dim)) {
        c.text(from, base, buf, size, { bold: prev.b, ink: prev.dim ? DIM : ink });
        buf = '';
        from = at + w.sp;
      }
      buf += (buf && w.sp ? ' ' : '') + w.t;
      at += w.sp + w.w;
    });
    const last = row[row.length - 1];
    if (last) c.text(from, base, buf, size, { bold: last.b, ink: last.dim ? DIM : ink });
  };
  const wide = (row: readonly Word[]): number => row.reduce((s, w) => s + w.sp + w.w, 0);

  const flow = (runs: readonly Run[], size: number, x: number, max: number, o: { bold?: boolean; ink?: number; center?: boolean } = {}): void => {
    const h = size * LEAD;
    const all = lines(runs, size, max, o.bold);
    all.forEach((row, i) => {
      if (all.length > 1 && (i === 0 || i === all.length - 2)) need(h * 2);
      else need(h);
      say(row, o.center ? x + (max - wide(row)) / 2 : x, y + size, size, o.ink);
      y += h;
    });
  };

  const table = (t: Extract<Block, { k: 'table' }>, tail: number): void => {
    const all = [...t.head, ...t.body, ...t.foot];
    const n = Math.max(1, ...all.map(r => r.reduce((s, x) => s + (x.span ?? 1), 0)));
    const min = Array<number>(n).fill(0);
    const max = Array<number>(n).fill(0);
    const measure = (rows: readonly Cell[][], f: Face, head: boolean): void => rows.forEach(r => {
      let i = 0;
      for (const x of r) {
        if ((x.span ?? 1) === 1) {
          const s = tidy(x.t, f);
          const full = widthOf(f, s, CELL) + PAD * 2 + 0.1;
          const word = Math.max(0, ...s.split(/ +/).map(w => widthOf(f, w, CELL))) + PAD * 2 + 0.1;
          min[i] = Math.max(min[i], !head && (x.r || x.nw) ? full : word);
          max[i] = Math.max(max[i], full);
        }
        i += x.span ?? 1;
      }
    });
    measure(t.head, bold, true);
    measure(t.body, reg, false);
    measure(t.foot, bold, false);
    const sum = (a: readonly number[]): number => a.reduce((s, v) => s + v, 0);
    const lo = sum(min);
    const hi = sum(max);
    const w = lo >= WIDE ? min.map(v => v * WIDE / lo) : hi <= WIDE ? max.map(v => v * WIDE / hi) : min.map((v, i) => v + (WIDE - lo) * (max[i] - v) / (hi - lo));
    const lh = CELL * 1.3;
    const build = (r: readonly Cell[], f: Face): { x: number; w: number; rows: string[]; r: boolean }[] => {
      let i = 0;
      let x = MARGIN;
      return r.map(q => {
        const cw = sum(w.slice(i, i + (q.span ?? 1)));
        i += q.span ?? 1;
        const out = { x, w: cw, rows: wrap(f, tidy(q.t, f), CELL, cw - PAD * 2 + 0.05), r: !!q.r };
        x += cw;
        return out;
      });
    };
    const tall = (r: readonly { rows: string[] }[]): number => Math.max(1, ...r.map(q => q.rows.length)) * lh + PAD * 1.6;
    const put = (r: ReturnType<typeof build>, f: Face, fill?: number): void => {
      const h = tall(r);
      r.forEach(q => { if (fill !== undefined) c.fill(q.x, y, q.w, h, fill); });
      r.forEach(q => {
        q.rows.forEach((s, i) => c.text(q.r ? q.x + q.w - PAD - widthOf(f, s, CELL) : q.x + PAD, y + PAD * 0.8 + CELL * 0.95 + i * lh, s, CELL, { bold: f === bold }));
        c.line(q.x, y, q.x + q.w, y);
        c.line(q.x, y + h, q.x + q.w, y + h);
        c.line(q.x, y, q.x, y + h);
        c.line(q.x + q.w, y, q.x + q.w, y + h);
      });
      y += h;
    };
    const head = t.head.map(r => build(r, bold));
    const body = t.body.map(r => build(r, reg));
    const foot = t.foot.map(r => build(r, bold));
    const headH = sum(head.map(tall));
    const footH = sum(foot.map(tall));
    const cap = (): void => head.forEach(r => put(r, bold, 0xec));
    y += 5;
    need(headH + (body.length ? tall(body[0]) : 0) + (body.length < 2 ? footH + tail : 0));
    cap();
    body.forEach((r, i) => {
      const h = tall(r) + (i === body.length - 1 ? footH + tail : 0);
      if (i && y + h > BOTTOM) {
        next();
        cap();
      }
      put(r, reg);
    });
    foot.forEach(r => put(r, bold, 0xf5));
    y += 3;
  };

  const row = (b: Extract<Block, { k: 'row' }>): void => {
    const size = 9.5;
    const lh = size * LEAD;
    const cols = b.cols.map((pieces, i) => {
      const x = MARGIN + WIDE * b.at.slice(0, i).reduce((s, v) => s + v, 0);
      const max = WIDE * b.at[i] - (i < b.cols.length - 1 ? 8 : 0);
      const imgs = pieces.flatMap(q => ('img' in q && pics.has(q.img) ? [{ q, p: pics.get(q.img) as Pic }] : []));
      const room = imgs.reduce((s, o) => s + Math.min(120, o.q.h * o.p.w / o.p.h) + 6, 0);
      const first = pieces.findIndex(q => 'img' in q);
      const runsOf = (list: readonly Piece[]): Run[] => list.flatMap(q => ('img' in q ? [] : [q]));
      const before = first < 0 ? [] : lines(runsOf(pieces.slice(0, first)), size, max);
      const lead = before.length ? wide(before[0]) + 4 : 0;
      const rows = lines(runsOf(first < 0 ? pieces : pieces.slice(first)), size, Math.max(60, max - lead - room));
      return { x, max, imgs, before, lead, room, rows };
    });
    const pic = Math.max(0, ...cols.flatMap(q => q.imgs.map(o => o.q.h)));
    const h = Math.max(pic, lh * Math.max(1, ...cols.map(q => q.rows.length)));
    y += b.gap ?? 4;
    need(h + 4);
    const base = pic ? y + h - lh * (Math.max(1, ...cols.map(q => q.rows.length)) - 1) - 6 : y + size;
    cols.forEach((q, i) => {
      if (q.before[0]) say(q.before[0], q.x, base, size);
      let x = q.x + q.lead;
      for (const { q: im, p } of q.imgs) {
        const k = Math.min(im.h / p.h, 120 / p.w);
        c.draw(p.id, x, y + h - p.h * k, p.w * k, p.h * k);
        x += p.w * k + 6;
      }
      q.rows.forEach((r, j) => say(r, b.ends && i ? q.x + q.max - wide(r) : x, base + j * lh, size));
    });
    y += h;
    if (b.rule) {
      y += 3;
      c.line(MARGIN, y, MARGIN + WIDE, y);
      y += 3;
    }
  };

  const ahead = (b: Block | undefined): number => {
    if (!b) return 0;
    if (b.k === 'table') return 70;
    if (b.k === 'photo') return PHOTO.h + 40;
    return 34;
  };

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.k === 'text') {
      const l = LOOKS[b.look ?? 'body'];
      y += y > MARGIN ? l.top : 0;
      if (b.look === 'h2') need(l.size * LEAD + ahead(blocks[i + 1]));
      flow(b.runs, l.size, MARGIN, WIDE, l);
    } else if (b.k === 'item') {
      const x = MARGIN + 4 + b.deep * 14;
      const size = 9.5;
      const in_ = Math.max(12, widthOf(reg, clean(b.mark, reg), size) + 5);
      y += 2;
      need(size * LEAD * Math.min(2, lines(b.runs, size, WIDE - (x - MARGIN) - in_).length));
      c.text(x, y + size, clean(b.mark, reg), size);
      flow(b.runs, size, x + in_, WIDE - (x - MARGIN) - in_);
    } else if (b.k === 'table') table(b, tailOf(reg, bold, blocks.slice(i + 1), pics));
    else if (b.k === 'row') row(b);
    else if (b.k === 'rule') {
      y += 6;
      need(20);
      c.line(MARGIN, y, MARGIN + WIDE, y);
    } else {
      const pair = [b, blocks[i + 1]].filter((q): q is Extract<Block, { k: 'photo' }> => q?.k === 'photo');
      if (pair.length > 1) i++;
      const set = pair.map(q => {
        const p = pics.get(q.img);
        const k = p ? Math.min(PHOTO.w / p.w, PHOTO.h / p.h) : 0;
        return { p, w: (p?.w ?? 0) * k, h: (p?.h ?? 0) * k, rows: lines([{ t: q.note }], 8, PHOTO.w) };
      });
      const h = Math.max(...set.map(q => q.h));
      const t = Math.max(...set.map(q => q.rows.length)) * 8 * LEAD;
      y += 6;
      need(h + t + 4);
      set.forEach((q, j) => {
        const x = MARGIN + j * (PHOTO.w + 16);
        if (q.p) c.draw(q.p.id, x, y, q.w, q.h);
        q.rows.forEach((r, m) => say(r, x, y + h + 10 + m * 8 * LEAD, 8, DIM));
      });
      y += h + t + 4;
    }
  }
  const total = c.count;
  if (total > 1) for (let i = 0; i < total; i++) {
    const s = `Страница ${i + 1} из ${total}`;
    c.text(MARGIN + WIDE - widthOf(reg, s, 7.5), A4.h - MARGIN + 4 - 6, s, 7.5, { ink: DIM }, i);
  }
  return y;
}
