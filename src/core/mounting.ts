import { breakerN, withN } from './busbars';
import { assembly } from './assembly';
import type { Core } from './assembly';
import { layout } from './calc';
import { fs } from './format';
import { ROWLEN } from './norms';
import type { Calc, Device, Row } from './types';

export const MOD = 18;
const DH = 76;
export const PINY = 6;
const TAG = 46;
const TAGH = 30;
const TAGY = 10;
const LG = 5;
const PAD = 8;
const COMBZ = 22;
const GG = 5;
const HS = 14;
const BUSH = 8;
const BUSL = 46;
const M = 10;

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
  s?: number;
  lx?: number;
  ly?: number;
}

export interface Mount {
  w: number;
  h: number;
  rails: { x: number; y: number; w: number }[];
  devs: MDev[];
  combs: MComb[];
  tags: MTag[];
  buses: MBus[];
  wires: MWire[];
  input: MTag | null;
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
  s?: number;
  li?: number;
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

export function mounting(a: Calc): Mount | null {
  const asm = assembly(a);
  if (!asm.rails.length) return null;
  const three = a.c.supply === 3;
  const len = ROWLEN[a.size] ?? 12;
  const slots = layout(a.devs, len);
  const R = asm.rails.length;
  const railW = len * MOD;
  const rowById = new Map<string, Row>();
  a.rows.forEach(x => rowById.set(x.l.id, x));
  const pc = (x: Row | undefined): Core => (!three ? 'L' : x && (x.l.phase === 'L2' || x.l.phase === 'L3') ? x.l.phase : 'L1');
  const full: Core[] = three ? [...PH, 'N'] : ['L', 'N'];
  const coresOf = (d: Device): Core[] => {
    const x = d.lid ? rowById.get(d.lid) : undefined;
    if (d.kind === 'in' || d.kind === 'vr' || d.kind === 'spd') return full;
    if (d.kind === 'uzo') {
      const u = a.uzos.find(v => v.zone === d.zone);
      return u?.four ? [...PH, 'N'] : [pc(u ? a.rows[u.groups[0]] : undefined), 'N'];
    }
    if (d.kind === 'mcb') return [...(x?.r.three ? PH : [pc(x)]), ...(withN(d) ? ['N' as const] : [])];
    if (d.kind === 'rcd') return x?.r.three ? [...PH, 'N'] : [pc(x), 'N'];
    return [];
  };
  const pinsAt = (x: number, w: number, cs: Core[]): MPin[] => cs.map((c, i) => ({ c, x: x + (i + 0.5) * w / cs.length }));
  const railTop: number[] = [];
  const chLane: number[] = [];
  const lineTop: number[] = [];
  const devs: MDev[] = a.devs.map((d, k) => {
    const x = slots[k].col * MOD;
    const w = d.mod * MOD;
    const cs = coresOf(d);
    const gi = d.lid !== undefined && (d.kind === 'mcb' || d.kind === 'rcd') ? a.rows.findIndex(x => x.l.id === d.lid) : -1;
    return { x, y: 0, w, h: DH, kind: d.kind, label: d.label, sub: d.sub, title: d.title, ...(gi >= 0 ? { g: 'Г' + (gi + 1) } : {}), top: pinsAt(x, w, cs), bot: d.kind === 'spd' ? pinsAt(x, w, ['PE']) : pinsAt(x, w, cs) };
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
    return { b, n, w: Math.max(n * HS + 8, (b.name.length + 12) * 5) };
  });
  const bandOf = (b: (typeof asm.buses)[number]): number => {
    if (b.kind === 'pe') return R - 1;
    const k = b.uzo !== undefined ? a.devs.findIndex(d => d.kind === 'uzo' && d.zone === a.uzos[b.uzo as number].zone) : a.devs.findIndex(d => d.kind === 'in');
    return k >= 0 ? slots[k].row : 0;
  };
  const bandX: number[] = Array.from({ length: R }, () => 0);
  const placed: { line: number; x: number }[] = busSpecs.map(s => {
    const line = bandOf(s.b);
    const x = bandX[line];
    bandX[line] += s.w + 12;
    return { line, x };
  });
  const W = Math.max(railW, ...bandX.map(x => x - 12));
  const lanes: number[] = Array.from({ length: 2 * R }, () => 0);
  let gl = 0;
  let gr = 0;
  const raws: Raw[] = [];
  const top = (k: number, p: MPin): End => ({ x: p.x, y: () => railTop[rowOf(k)] + PINY, ch: 2 * rowOf(k) });
  const bot = (k: number, p: MPin): End => ({ x: p.x, y: () => railTop[rowOf(k)] + DH - PINY, ch: 2 * rowOf(k) + 1 });
  const lane = (ch: number): Y => {
    const i = lanes[ch]++;
    return () => chLane[ch] + i * LG;
  };
  const route = (s: End, t: End, side: 'l' | 'r', c: Core, k: WireKind, ref: string, w?: number) => {
    let pts: [number, Y][];
    if (s.ch === t.ch) {
      const y = lane(s.ch);
      pts = [[s.x, s.y], [s.x, y], [t.x, y], [t.x, t.y]];
    } else {
      const ya = lane(s.ch);
      const yb = lane(t.ch);
      const gx = side === 'l' ? -(6 + gl++ * GG) : W + 6 + gr++ * GG;
      pts = [[s.x, s.y], [s.x, ya], [gx, ya], [gx, yb], [t.x, yb], [t.x, t.y]];
    }
    raws.push({ c, k, ref, pts, ...(w ? { s: w } : {}) });
  };
  const riser = (sk: number, sp: MPin, tk: number, tp: MPin, i: number, ref: string, w?: number) => {
    const r = rowOf(sk);
    const rx = devs[tk].x - 3 - i * 3;
    const yb: Y = () => railTop[r] + DH + 4 + i * 3;
    const yt: Y = () => railTop[r] - 15 - i * 3;
    raws.push({ c: sp.c, k: 'jump', ref, pts: [[sp.x, () => railTop[r] + DH - PINY], [sp.x, yb], [rx, yb], [rx, yt], [tp.x, yt], [tp.x, () => railTop[r] + PINY]], li: 3, ...(w ? { s: w } : {}) });
  };
  const pick = (ps: MPin[], c: Core): MPin | undefined => ps.find(p => p.c === c) ?? ps.find(p => p.c !== 'N' && p.c !== 'PE');
  const jump = (sk: number, tk: number, cores: Core[], ref: string, w?: number) => {
    if (sk < 0 || tk < 0) return;
    const adj = tk === sk + 1 && rowOf(sk) === rowOf(tk);
    cores.filter(c => c !== 'N').forEach((c, i) => {
      const sp = pick(devs[sk].bot, c);
      const tp = pick(devs[tk].top, c);
      if (!sp || !tp) return;
      if (adj) riser(sk, sp, tk, tp, i, ref, i === 0 ? w : undefined);
      else route(bot(sk, sp), top(tk, tp), 'l', c, 'jump', ref, i === 0 ? w : undefined);
    });
  };
  const inK = a.devs.findIndex(d => d.kind === 'in');
  const input: MTag | null = inK >= 0 ? { g: 'Ввод', cable: a.inS ? (three ? '5' : '3') + '×' + fs(a.inS) : '', x: devs[inK].x + 2, y: 0, w: devs[inK].w - 4, h: TAGH } : null;
  const inTagBot = (): number => M + 4 + TAGH;
  const contactor = byName('Контактор ввода');
  asm.wires.forEach(w => {
    if (w.from === 'Реле напряжения' && w.to === 'Контактор ввода') return;
    jump(byName(w.from), byName(w.to), w.cores.map(x => x.c), w.to, w.s);
  });
  if (contactor >= 0 && inK >= 0) jump(inK, contactor, full, 'Контактор ввода', asm.wires[0]?.s);
  const spdK = byName('УЗИП');
  if (spdK >= 0 && inK >= 0) jump(inK, spdK, full, 'УЗИП');
  const tags: MTag[] = [];
  const tagOf = new Map<string, { k: number; tag: MTag }>();
  asm.lines.forEach(l => {
    const k = a.devs.findIndex(d => d.lid === a.rows[l.idx].l.id);
    if (k < 0) return;
    const d = devs[k];
    const x = a.rows[l.idx];
    const tag: MTag = { g: l.g, cable: (x.r.three ? 5 : 3) + '×' + fs(x.r.S as number), x: d.x + 2, y: 0, w: d.w - 4, h: TAGH };
    tags.push(tag);
    tagOf.set(l.g, { k, tag });
    const r = rowOf(k);
    d.bot.forEach(p => raws.push({ c: p.c, k: 'line', ref: l.g, pts: [[p.x, () => railTop[r] + DH - PINY], [p.x, () => railTop[r] + DH + TAGY]] }));
  });
  const tagEnd = (g: string, c: 'N' | 'PE'): End | null => {
    const t = tagOf.get(g);
    if (!t) return null;
    const r = rowOf(t.k);
    const cx = t.tag.x + t.tag.w / 2;
    return { x: c === 'N' ? cx - 3 : cx + 3, y: () => railTop[r] + DH + TAGY + TAGH, ch: 2 * r + 1 };
  };
  const holes: MBus[] = [];
  const jobs: { from: End; to: End; c: Core; k: WireKind; ref: string; key: number }[] = [];
  busSpecs.forEach((s, bi) => {
    const pl = placed[bi];
    const bus: MBus = { kind: s.b.kind, name: s.b.name, x: pl.x, y: 0, w: s.w, holes: [], size: (s.b.count > 1 ? s.b.count + ' × ' : '') + s.b.holes };
    for (let i = 0; i < s.n; i++) {
      const t = s.b.terms[i];
      bus.holes.push({ x: pl.x + 4 + HS / 2 + i * HS, t: t ?? '', label: t ? holeLabel(t) : '' });
    }
    holes.push(bus);
    const c: Core = s.b.kind === 'pe' ? 'PE' : 'N';
    s.b.terms.forEach((t, i) => {
      const hole: End = { x: bus.holes[i].x, y: () => lineTop[pl.line], ch: 2 * pl.line + 1 };
      const out = (from: End | null, ref: string, k: WireKind = 'feed') => {
        if (from) jobs.push({ from, to: hole, c, k, ref, key: hole.x });
      };
      const feed = (k: number, ref: string) => {
        const p = k >= 0 ? devs[k].top.find(q => q.c === 'N') : undefined;
        if (p) jobs.push({ from: hole, to: top(k, p), c, k: 'feed', ref, key: hole.x });
      };
      if (t === 'PE ввода') {
        if (input) out({ x: input.x + input.w - 3, y: inTagBot, ch: 0 }, 'Ввод', 'in');
      } else if (t === 'N ввода') {
        const p = inK >= 0 ? devs[inK].bot.find(q => q.c === 'N') : undefined;
        if (p) out(bot(inK, p), 'Ввод');
      } else if (t === 'УЗИП') {
        const k = byName(t);
        if (c === 'N') feed(k, t);
        else if (k >= 0) out(bot(k, devs[k].bot[0]), t);
      } else if (t === 'Реле напряжения') feed(byName(t), t);
      else if (/^УЗО .*выход N$/.test(t)) {
        const k = byName(t);
        const p = k >= 0 ? devs[k].bot.find(q => q.c === 'N') : undefined;
        if (p) out(bot(k, p), t);
      } else if (t.startsWith('УЗО')) feed(byName(t), t);
      else if (t.startsWith('гребёнка')) feed(byName(t), t);
      else if (/^Г\d+$/.test(t)) {
        const k = byName(t);
        const x = a.rows[Number(t.slice(1)) - 1];
        if (c === 'N' && x && (x.r.rcbo || breakerN(x.r))) feed(k, t);
        else out(tagEnd(t, c), t, 'line');
      }
    });
  });
  jobs.sort((p, q) => p.key - q.key).forEach(j => route(j.from, j.to, 'r', j.c, j.k, j.ref));
  if (input) {
    devs[inK].top.forEach(p => raws.push({ c: p.c, k: 'in', ref: 'Ввод', pts: [[p.x, inTagBot], [p.x, () => railTop[0] + PINY]] }));
  }
  let y = M;
  for (let k = 0; k < R; k++) {
    if (k === 0 && input) input.y = y + 4;
    chLane[2 * k] = y + (k === 0 && input ? TAG : 0) + PAD;
    y = chLane[2 * k] + Math.max(0, lanes[2 * k] - 1) * LG + PAD + COMBZ;
    railTop[k] = y;
    y += DH;
    chLane[2 * k + 1] = y + TAG + PAD;
    y = chLane[2 * k + 1] + Math.max(0, lanes[2 * k + 1] - 1) * LG + PAD;
    lineTop[k] = y;
    if (bandX[k] > 0) y += BUSH + BUSL;
  }
  const h = y + M;
  const ox = M + 6 + gl * GG;
  const w = ox + W + 6 + gr * GG + M;
  devs.forEach((d, k) => {
    d.x += ox;
    d.y = railTop[rowOf(k)];
    d.top.forEach(p => { p.x += ox; });
    d.bot.forEach(p => { p.x += ox; });
  });
  tagOf.forEach(({ k, tag }) => {
    tag.x += ox;
    tag.y = railTop[rowOf(k)] + DH + TAGY;
  });
  if (input) input.x += ox;
  holes.forEach((b, bi) => {
    b.x += ox;
    b.y = lineTop[placed[bi].line];
    b.holes.forEach(o => { o.x += ox; });
  });
  const wires: MWire[] = raws.map(r => {
    const pts = r.pts.map(([x, f]) => [x + ox, f()] as [number, number]);
    const out: MWire = { c: r.c, k: r.k, ref: r.ref, pts };
    if (r.s) {
      out.s = r.s;
      let best = -1;
      pts.slice(1).forEach(([x, yy], i) => {
        const [px, py] = pts[i];
        const l = r.li === undefined ? Math.abs(x - px) : i === r.li ? 1 : 0;
        if (yy === py && l > best) {
          best = l;
          out.lx = (x + px) / 2;
          out.ly = yy - 2;
        }
      });
    }
    return out;
  });
  const combs: MComb[] = asm.rails.flatMap((rail, ri) => rail.combs.map(cb => {
    const ks = cb.devs.map(byName).filter(k => k >= 0);
    const first = devs[ks[0]];
    const lastD = devs[ks[ks.length - 1]];
    const lead = first.top[0]?.c ?? 'L';
    const cores: Core[] = cb.poles === '1P' ? [lead] : cb.poles === '2P' ? [lead, 'N'] : cb.poles === '3P' ? [...PH] : [...PH, 'N'];
    return { x: first.x + 2, y: railTop[ri] - 5, w: lastD.x + lastD.w - first.x - 4, cores, teeth: ks.flatMap(k => devs[k].top) };
  }));
  const rails = Array.from({ length: R }, (_, k) => ({ x: ox - 3, y: railTop[k] + DH / 2 - 9, w: railW + 6 }));
  return { w, h, rails, devs, combs, tags, buses: holes, wires, input };
}
