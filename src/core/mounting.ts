import { breakerN, withN } from './busbars';
import { assembly } from './assembly';
import type { Core } from './assembly';
import { layout, shieldCount } from './calc';
import { autoIcu } from './devset';
import { fs } from './format';
import { ROWLEN } from './norms';
import type { Calc, Device, Row } from './types';

export const MOD = 18;
export const DH = 84;
export const PINY = 9;
export const FRAME = 14;
const DOOR = 46;
const EDGE = 4;
const LG = 3.2;
const PAD = 9;
const COMBZ = 13;
const GG = 3.4;
const CL = 4.4;
const HS = 7;
const MARKH = 11;
const TAGH = 54;
const INH = 20;
const BUSL = 38;
const GAP = 26;

export interface MPin {
  c: Core;
  x: number;
}

export interface MDev {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: Device['kind'];
  label: string;
  sub: string;
  title: string;
  g?: string;
  cap: string;
  my: number;
  d: Device;
  ty?: string;
  icu: number | null;
  top: MPin[];
  bot: MPin[];
}

export interface MComb {
  x: number;
  y: number;
  w: number;
  cores: Core[];
  teeth: MPin[];
}

export interface MTag {
  g: string;
  name: string;
  cable: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MHole {
  x: number;
  t: string;
  label: string;
}

export interface MBus {
  kind: 'n' | 'pe';
  name: string;
  x: number;
  y: number;
  w: number;
  holes: MHole[];
  size: string;
}

export type WireKind = 'in' | 'jump' | 'feed' | 'line';

export interface MWire {
  c: Core;
  k: WireKind;
  ref: string;
  pts: [number, number][];
  sq: number;
  s?: number;
  lx?: number;
  ly?: number;
}

export interface MSheath {
  g: string;
  x: number;
  y: number;
  h: number;
}

export interface MBox {
  x: number;
  y: number;
  w: number;
  h: number;
  door: number;
  glands: { x: number; w: number }[];
}

export interface Mount {
  w: number;
  h: number;
  boxes: MBox[];
  sheaths: MSheath[];
  rails: { x: number; y: number; w: number }[];
  devs: MDev[];
  combs: MComb[];
  tags: MTag[];
  buses: MBus[];
  wires: MWire[];
  input: MTag | null;
  cuts: number[];
}

type Y = () => number;

interface End {
  x: number;
  y: Y;
  ch: number;
}

interface Raw {
  c: Core;
  k: WireKind;
  ref: string;
  pts: [number, Y][];
  sq: number;
  s?: number;
}

const PH: Core[] = ['L1', 'L2', 'L3'];

const holeLabel = (t: string): string => {
  if (/^Г\d+$/.test(t)) return t;
  if (t.endsWith('ввода')) return 'ввод';
  if (t === 'Реле напряжения') return 'РН';
  if (t.startsWith('УЗО')) return 'УЗО';
  const m = /^гребёнка (Г\d+)/.exec(t);
  return m ? m[1] + '…' : t;
};

const WIDE_CAP: Partial<Record<Device['kind'], string>> = { in: 'Ввод', spd: 'УЗИП', vr: 'Реле напряжения', prio: 'Приоритет' };

const capOf = (d: Device): string => {
  if (d.kind === 'uzo') return d.zone ?? 'УЗО';
  if (d.label.startsWith('КМ')) return d.kind === 'vr' ? 'Контактор' : d.sub;
  return WIDE_CAP[d.kind] ?? '';
};

const pinsAt = (x: number, mod: number, cs: Core[]): MPin[] => cs.map((c, i) => {
  const k = (i + 0.5) * mod / cs.length;
  return { c, x: x + (cs.length <= mod ? Math.floor(k) + 0.5 : k) * MOD };
});

export function mounting(a: Calc): Mount | null {
  const asm = assembly(a);
  if (!asm.rails.length) return null;
  const three = a.c.supply === 3;
  const len = ROWLEN[a.size] ?? 12;
  const slots = layout(a.devs, len);
  const per = Math.max(1, Math.round(a.size / len));
  const nBox = Math.max(shieldCount(a), Math.ceil(asm.rails.length / per));
  const R = nBox * per;
  const railW = len * MOD;
  const rowById = new Map<string, Row>();
  a.rows.forEach(x => rowById.set(x.l.id, x));
  const pc = (x: Row | undefined): Core => (!three ? 'L' : x && (x.l.phase === 'L2' || x.l.phase === 'L3') ? x.l.phase : 'L1');
  const full: Core[] = three ? [...PH, 'N'] : ['L', 'N'];
  const trio = (d: Device): boolean => d.kind === 'vr' && d.mod === 6;
  const coresOf = (d: Device): Core[] => {
    const x = d.lid ? rowById.get(d.lid) : undefined;
    if (trio(d)) return PH.flatMap(p => [p, 'N' as const]);
    if (d.kind === 'in' || d.kind === 'vr' || d.kind === 'spd') return full;
    if (d.kind === 'uzo') {
      const u = a.uzos.find(v => v.zone === d.zone);
      return u?.four ? [...PH, 'N'] : [pc(u ? a.rows[u.groups[0]] : undefined), 'N'];
    }
    if (d.kind === 'mcb') return [...(x?.r.three ? PH : [pc(x)]), ...(withN(d) ? ['N' as const] : [])];
    if (d.kind === 'rcd') return x?.r.three ? [...PH, 'N'] : [pc(x), 'N'];
    return [];
  };
  const railTop: number[] = [];
  const chLane: number[] = [];
  const lineY: number[] = [];
  const devs: MDev[] = a.devs.map((d, k) => {
    const x = slots[k].col * MOD;
    const cs = coresOf(d);
    const own = d.lid !== undefined && (d.kind === 'mcb' || d.kind === 'rcd');
    const gi = own ? a.rows.findIndex(y => y.l.id === d.lid) : -1;
    const row = gi >= 0 ? a.rows[gi] : undefined;
    const u = d.kind === 'uzo' ? a.uzos.find(v => v.zone === d.zone) : undefined;
    const ty = u ? u.rt + (u.sel ? ' S' : '') : d.kind === 'rcd' ? row?.r.rcdT : undefined;
    return {
      x, y: 0, w: d.mod * MOD, h: DH, kind: d.kind, label: d.label, sub: d.sub, title: d.title, d, cap: capOf(d), my: 0,
      icu: row || d.kind === 'in' ? row?.r.icu ?? autoIcu(a.c.zs) : null,
      ...(ty ? { ty } : {}),
      ...(gi >= 0 ? { g: 'Г' + (gi + 1) } : {}),
      top: pinsAt(x, d.mod, cs),
      bot: d.kind === 'spd' ? [{ c: 'PE', x: x + MOD / 2 }] : pinsAt(x, d.mod, cs)
    };
  });
  const rowOf = (k: number): number => slots[k].row;
  const byName = (name: string): number => {
    if (name === 'Вводной автомат') return a.devs.findIndex(d => d.kind === 'in');
    if (name === 'Реле напряжения') return a.devs.findIndex(d => d.kind === 'vr');
    if (name === 'Контактор ввода') return a.devs.findIndex((d, k) => d.kind === 'vr' && k > a.devs.findIndex(v => v.kind === 'vr'));
    if (name === 'УЗИП') return a.devs.findIndex(d => d.kind === 'spd');
    const u = /^УЗО «(.*)»/.exec(name);
    if (u) return a.devs.findIndex(d => d.kind === 'uzo' && d.zone === u[1]);
    const g = /Г(\d+)/.exec(name);
    if (g) {
      const x = a.rows[Number(g[1]) - 1];
      return x ? a.devs.findIndex(d => d.lid === x.l.id) : -1;
    }
    return -1;
  };
  const busSpecs = asm.buses.map(b => {
    const n = b.holes * b.count;
    return { b, n, w: Math.max(n * HS + 14, (b.name.length + 9) * 3.7) };
  });
  const lineX: number[] = [];
  const placed = busSpecs.map(s => {
    let line = Math.max(0, lineX.length - 1);
    const pe = s.b.kind === 'pe';
    if (!lineX.length || pe || lineX[line] + s.w > railW) line = lineX.push(0) - 1;
    const x = lineX[line];
    lineX[line] += s.w + 12;
    return { line, x };
  });
  const W = Math.max(railW, ...lineX.map(x => x - 12));
  const BL = lineX.length;
  const lanes: number[] = Array.from({ length: 2 * R + BL }, () => 0);
  let gl = 0;
  const raws: Raw[] = [];
  const top = (k: number, p: MPin): End => ({ x: p.x, y: () => railTop[rowOf(k)] + PINY, ch: 2 * rowOf(k) });
  const bot = (k: number, p: MPin): End => ({ x: p.x, y: () => railTop[rowOf(k)] + DH - PINY, ch: 2 * rowOf(k) + 1 });
  const lane = (ch: number): Y => {
    const i = lanes[ch]++;
    return () => chLane[ch] + i * LG;
  };
  const route = (s: End, t: End, c: Core, k: WireKind, ref: string, sq: number, w?: number) => {
    let pts: [number, Y][];
    if (s.ch === t.ch) {
      const y = lane(s.ch);
      pts = [[s.x, s.y], [s.x, y], [t.x, y], [t.x, t.y]];
    } else {
      const ya = lane(s.ch);
      const yb = lane(t.ch);
      const gx = -(7 + gl++ * GG);
      pts = [[s.x, s.y], [s.x, ya], [gx, ya], [gx, yb], [t.x, yb], [t.x, t.y]];
    }
    raws.push({ c, k, ref, pts, sq, ...(w ? { s: w } : {}) });
  };
  const riser = (sk: number, sp: MPin, tk: number, tp: MPin, i: number, ref: string, sq: number, w?: number) => {
    const r = rowOf(sk);
    const rx = devs[tk].x + 3 + i * 3;
    const yb = lane(2 * r + 1);
    const yt = lane(2 * r);
    raws.push({ c: sp.c, k: 'jump', ref, sq, pts: [[sp.x, () => railTop[r] + DH - PINY], [sp.x, yb], [rx, yb], [rx, yt], [tp.x, yt], [tp.x, () => railTop[r] + PINY]], ...(w ? { s: w } : {}) });
  };
  const pick = (ps: MPin[], c: Core): MPin | undefined => ps.find(p => p.c === c) ?? ps.find(p => p.c !== 'N' && p.c !== 'PE');
  const feedS = a.inS ?? 6;
  const jump = (sk: number, tk: number, cores: Core[], ref: string, w?: number) => {
    if (sk < 0 || tk < 0) return;
    const adj = tk === sk + 1 && rowOf(sk) === rowOf(tk);
    cores.filter(c => c !== 'N').forEach((c, i) => {
      const sp = pick(devs[sk].bot, c);
      const tp = pick(devs[tk].top, c);
      if (!sp || !tp) return;
      if (adj) riser(sk, sp, tk, tp, i, ref, w ?? feedS, i === 0 ? w : undefined);
      else route(bot(sk, sp), top(tk, tp), c, 'jump', ref, w ?? feedS, i === 0 ? w : undefined);
    });
  };
  const inK = a.devs.findIndex(d => d.kind === 'in');
  const input: MTag | null = inK >= 0 ? { g: 'Ввод', name: 'Кабель ввода', cable: a.inS ? (three ? '5' : '3') + '×' + fs(a.inS) : '', x: devs[inK].x + 4, y: 0, w: devs[inK].w - 8, h: INH } : null;
  const contactor = byName('Контактор ввода');
  asm.wires.forEach(w => {
    if (w.from === 'Реле напряжения' && w.to === 'Контактор ввода') return;
    jump(byName(w.from), byName(w.to), w.cores.map(x => x.c), w.to, w.s);
  });
  if (contactor >= 0 && inK >= 0) jump(inK, contactor, full, 'Контактор ввода', asm.wires[0]?.s);
  const spdK = byName('УЗИП');
  if (spdK >= 0 && inK >= 0) jump(inK, spdK, full, 'УЗИП');
  devs.forEach((d, k) => {
    if (!trio(a.devs[k])) return;
    const ns = d.top.filter(p => p.c === 'N');
    ns.slice(1).forEach((p, i) => route(top(k, ns[i]), top(k, p), 'N', 'feed', 'Реле напряжения', feedS));
  });
  const tags: MTag[] = [];
  const cables: { g: string; k: number; S: number; tag: MTag; x: number }[] = [];
  const order = new Map(asm.lines.map(l => [l.g, a.devs.findIndex(d => d.lid === a.rows[l.idx].l.id)]));
  const live = asm.lines.filter(l => (order.get(l.g) as number) >= 0);
  const rank = [...live].sort((p, q) => (order.get(p.g) as number) - (order.get(q.g) as number)).map(l => l.g);
  live.forEach(l => {
    const k = order.get(l.g) as number;
    const x = a.rows[l.idx];
    const S = x.r.S as number;
    const tag: MTag = { g: l.g, name: x.l.name.trim() || 'Без названия', cable: (x.r.three ? 5 : 3) + '×' + fs(S), x: devs[k].x + 1, y: 0, w: devs[k].w - 2, h: TAGH };
    tags.push(tag);
    cables.push({ g: l.g, k, S, tag, x: W + 12 + rank.indexOf(l.g) * CL });
  });
  const cableOf = new Map(cables.map(c => [c.g, c]));
  const sheathEnd = (k: number): number => railTop[rowOf(k)] + DH - 6;
  const coreX = (c: (typeof cables)[number], core: Core): number => {
    const all = [...devs[c.k].bot.map(p => p.c).filter(p => p !== 'N'), 'N', 'PE'];
    return c.x + (all.indexOf(core) - (all.length - 1) / 2) * (all.length > 3 ? 0.85 : 1.3);
  };
  [...cables].sort((p, q) => q.k - p.k).forEach(c => {
    const r = rowOf(c.k);
    [...devs[c.k].bot].reverse().forEach(p => {
      const y = lane(2 * r + 1);
      const x = coreX(c, p.c);
      raws.push({ c: p.c, k: 'line', ref: c.g, sq: c.S, pts: [[x, () => sheathEnd(c.k)], [x, y], [p.x, y], [p.x, () => railTop[r] + DH - PINY]] });
    });
  });
  const holes: MBus[] = [];
  const left: { from: End; to: End; c: Core; k: WireKind; ref: string; key: number; sq: number }[] = [];
  const right: { g: string; c: Core; hole: End }[] = [];
  busSpecs.forEach((s, bi) => {
    const pl = placed[bi];
    const bus: MBus = { kind: s.b.kind, name: s.b.name, x: pl.x, y: 0, w: s.w, holes: [], size: (s.b.count > 1 ? s.b.count + ' × ' : '') + s.b.holes };
    for (let i = 0; i < s.n; i++) {
      const t = s.b.terms[i];
      bus.holes.push({ x: pl.x + 7 + HS / 2 + i * HS, t: t ?? '', label: t ? holeLabel(t) : '' });
    }
    holes.push(bus);
    const c: Core = s.b.kind === 'pe' ? 'PE' : 'N';
    s.b.terms.forEach((t, i) => {
      const hole: End = { x: bus.holes[i].x, y: () => lineY[pl.line], ch: 2 * R + pl.line };
      const out = (from: End, ref: string, sq: number, k: WireKind = 'feed') => left.push({ from, to: hole, c, k, ref, key: hole.x, sq });
      const feed = (k: number, ref: string, sq: number) => {
        const p = k >= 0 ? devs[k].top.find(q => q.c === 'N') : undefined;
        if (p) left.push({ from: hole, to: top(k, p), c, k: 'feed', ref, key: hole.x, sq });
      };
      if (t === 'PE ввода') {
        if (input) out({ x: input.x + input.w - 2, y: () => input.y + INH, ch: 0 }, 'Ввод', feedS, 'in');
      } else if (t === 'N ввода') {
        const p = inK >= 0 ? devs[inK].bot.find(q => q.c === 'N') : undefined;
        if (p) out(bot(inK, p), 'Ввод', feedS);
      } else if (t === 'УЗИП') {
        const k = byName(t);
        if (c === 'N') feed(k, t, feedS);
        else if (k >= 0) out(bot(k, devs[k].bot[0]), t, feedS);
      } else if (t === 'Реле напряжения') feed(byName(t), t, feedS);
      else if (/^УЗО .*выход N$/.test(t)) {
        const k = byName(t);
        const p = k >= 0 ? devs[k].bot.find(q => q.c === 'N') : undefined;
        if (p) out(bot(k, p), t, feedS);
      } else if (t.startsWith('УЗО') || t.startsWith('гребёнка')) feed(byName(t), t, feedS);
      else if (/^Г\d+$/.test(t)) {
        const x = a.rows[Number(t.slice(1)) - 1];
        if (c === 'N' && x && (x.r.rcbo || breakerN(x.r))) feed(byName(t), t, x.r.S ?? feedS);
        else if (cableOf.has(t)) right.push({ g: t, c, hole });
      }
    });
  });
  left.sort((p, q) => q.key - p.key).forEach(j => route(j.from, j.to, j.c, j.k, j.ref, j.sq));
  right.sort((p, q) => p.hole.x - q.hole.x).forEach(({ g, c, hole }) => {
    const cb = cableOf.get(g) as (typeof cables)[number];
    const y = lane(hole.ch);
    const x = coreX(cb, c);
    raws.push({ c, k: 'line', ref: g, sq: cb.S, pts: [[x, () => sheathEnd(cb.k)], [x, y], [hole.x, y], [hole.x, hole.y]] });
  });
  if (input) {
    devs[inK].top.forEach((p, i, all) => {
      const x = input.x + 3 + i * (input.w - 10) / Math.max(1, all.length - 1);
      const y = lane(0);
      raws.push({ c: p.c, k: 'in', ref: 'Ввод', sq: feedS, pts: [[x, () => input.y + INH], [x, y], [p.x, y], [p.x, () => railTop[0] + PINY]] });
    });
  }
  const busy = new Set(slots.map(x => x.row));
  const boxes: MBox[] = [];
  const ox = 2 + DOOR + FRAME + EDGE + 7 + gl * GG + 5;
  const x0 = 2 + DOOR;
  const inner = ox + W + 12 + cables.length * CL + 6;
  const cuts: number[] = [];
  let y = 2;
  for (let k = 0; k < R; k++) {
    if (k % per === 0) {
      if (k) {
        const b = boxes[boxes.length - 1];
        b.h = y + FRAME - b.y;
        y += FRAME + GAP;
      }
      boxes.push({ x: x0, y, w: inner + FRAME - x0, h: 0, door: DOOR, glands: [] });
      y += FRAME;
    }
    if (k) cuts.push(k % per === 0 ? y - FRAME - GAP / 2 : y);
    if (k === 0 && input) {
      input.y = y;
      y += INH;
    }
    chLane[2 * k] = y + PAD;
    y = chLane[2 * k] + Math.max(0, lanes[2 * k] - 1) * LG + COMBZ;
    railTop[k] = y;
    y += DH;
    chLane[2 * k + 1] = y + PAD;
    if (!busy.has(k)) continue;
    y = chLane[2 * k + 1] + Math.max(0, lanes[2 * k + 1] - 1) * LG + PAD;
    devs.forEach((d, i) => { if (rowOf(i) === k) d.my = y; });
    y += MARKH + (cables.some(c => rowOf(c.k) === k) ? 1 + TAGH : 0) + 3;
  }
  for (let i = 0; i < BL; i++) {
    cuts.push(y);
    chLane[2 * R + i] = y + PAD;
    lineY[i] = chLane[2 * R + i] + Math.max(0, lanes[2 * R + i] - 1) * LG + PAD + 5;
    y = lineY[i] + BUSL;
  }
  const last = boxes[boxes.length - 1];
  last.h = y + FRAME - last.y;
  const h = last.y + last.h + 2;
  const w = last.x + last.w + 2;
  devs.forEach((d, k) => {
    d.x += ox;
    d.y = railTop[rowOf(k)];
    d.top.forEach(p => { p.x += ox; });
    d.bot.forEach(p => { p.x += ox; });
  });
  cables.forEach(({ k, tag }) => {
    tag.x += ox;
    tag.y = devs[k].my + MARKH + 1;
  });
  if (input) input.x += ox;
  holes.forEach((b, bi) => {
    b.x += ox;
    b.y = lineY[placed[bi].line];
    b.holes.forEach(o => { o.x += ox; });
  });
  const y1 = boxes[0].y;
  const sheaths: MSheath[] = cables.map(c => ({ g: c.g, x: c.x + ox, y: y1 + 2, h: sheathEnd(c.k) + 1 - y1 - 2 }));
  const trunk = { x: ox + W + 8, w: cables.length * CL + 4 };
  boxes.forEach((b, i) => {
    if (i === 0 && input) b.glands.push({ x: input.x - 4, w: input.w + 8 });
    if (cables.length && cables.some(c => rowOf(c.k) >= i * per)) b.glands.push(trunk);
  });
  const wires: MWire[] = raws.map(q => ({ c: q.c, k: q.k, ref: q.ref, sq: q.sq, pts: q.pts.map(([x, f]) => [x + ox, f()] as [number, number]), ...(q.s ? { s: q.s } : {}) }));
  const taken: [number, number][] = [];
  wires.filter(q => q.s).forEach(q => {
    const spots = q.pts.slice(1).flatMap(([x, yy], i) => {
      const [px, py] = q.pts[i];
      const l = Math.abs(x - px);
      return yy === py ? (l > 60 ? [0.5, 0.25, 0.75] : [0.5]).map(f => ({ x: px + (x - px) * f, y: yy - 2, l })) : [];
    }).sort((u, v) => v.l - u.l);
    const free = spots.find(o => taken.every(([x, yy]) => Math.abs(x - o.x) > 26 || Math.abs(yy - o.y) > 7)) ?? spots[0];
    if (!free) return;
    q.lx = free.x;
    q.ly = free.y;
    taken.push([free.x, free.y]);
  });
  const combs: MComb[] = asm.rails.flatMap((rail, ri) => rail.combs.map(cb => {
    const ks = cb.devs.map(byName).filter(k => k >= 0);
    const first = devs[ks[0]];
    const lastD = devs[ks[ks.length - 1]];
    const lead = first.top[0]?.c ?? 'L';
    const cores: Core[] = cb.poles === '1P' ? [lead] : cb.poles === '2P' ? [lead, 'N'] : cb.poles === '3P' ? [...PH] : [...PH, 'N'];
    return { x: first.x + 2, y: railTop[ri] - 2, w: lastD.x + lastD.w - first.x - 4, cores, teeth: ks.flatMap(k => devs[k].top) };
  }));
  const rails = Array.from({ length: R }, (_, k) => ({ x: ox - 5, y: railTop[k] + DH / 2 - 17.5, w: railW + 10 }));
  return { w, h, boxes, sheaths, rails, devs, combs, tags, buses: holes, wires, input, cuts };
}

const SHEET_RATIO = 1.28;

export function mountSheets(m: Mount): [number, number, number, number][] {
  const x = m.boxes[0].x - 2;
  const w = m.w - x;
  const max = w * SHEET_RATIO;
  const stops = [...m.cuts, m.h];
  const out: [number, number, number, number][] = [];
  let from = 0;
  while (from < m.h) {
    const far = stops.filter(c => c > from && c - from <= max);
    const to = far.length ? far[far.length - 1] : stops.find(c => c > from) ?? m.h;
    out.push([x, from, w, to - from]);
    from = to;
  }
  return out;
}
