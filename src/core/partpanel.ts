import type { Part, PartDev, PartDevKind, PartLine } from './partdata';
import { breakerOf, devOf } from './partcheck';

export interface PanelSlot {
  key: string;
  dev?: PartDev;
  line?: PartLine;
  no: string;
  kind: PartDevKind;
  label: string;
  sub: string;
  mod: number;
  act: 'keep' | 'off' | 'swap' | 'new';
  draft: boolean;
}

export const KIND_NAME: Record<PartDevKind, string> = { in: 'Вводной', rcd: 'УЗО', mcb: 'Автомат', rcbo: 'Дифавтомат', vr: 'Реле напряжения', spd: 'УЗИП', other: 'Другой аппарат' };

export const lineNo = (p: Part, id: string | undefined): string => {
  const i = p.lines.findIndex(l => l.id === id);
  return i < 0 ? '' : String(i + 1).padStart(2, '0');
};

const ORDER: Record<PartDevKind, number> = { in: 0, vr: 1, spd: 2, rcd: 3, rcbo: 4, mcb: 4, other: 5 };
const face = (kind: PartDevKind, In: number | undefined, curve = ''): string => (kind === 'vr' || kind === 'spd' ? KIND_NAME[kind].split(' ')[0] : In === undefined ? '?' : (kind === 'rcd' ? '' : curve) + In);

export function devName(d: PartDev): string {
  const name = d.name?.trim() || KIND_NAME[d.kind];
  if (d.In === undefined) return d.kind === 'vr' || d.kind === 'spd' || d.kind === 'other' ? name : name + ', номинал неизвестен';
  const leak = d.ma ? ', ' + d.ma + ' мА' : '';
  return name + ' ' + (d.curve && d.kind !== 'rcd' ? d.curve + d.In : d.In + ' А') + leak;
}

export function panelSlots(p: Part, when: 'was' | 'now'): PanelSlot[] {
  const byId = new Map(p.lines.map(l => [l.id, l]));
  const own = (d: PartDev, act: PanelSlot['act'], In: number | undefined, curve = d.curve as string | undefined, kind = d.kind, mod = d.mod): PanelSlot => {
    const line = d.line ? byId.get(d.line) : undefined;
    return { key: d.id, dev: d, ...(line ? { line } : {}), no: lineNo(p, d.line), kind, label: face(kind, In, curve), sub: d.ma && kind !== 'mcb' ? d.ma + ' мА' : '', mod, act, draft: act === 'keep' && d.sure === 'no' && d.In !== undefined };
  };
  const sorted = p.devs.map((d, i) => ({ d, i })).sort((a, b) => ORDER[a.d.kind] - ORDER[b.d.kind] || a.i - b.i).map(x => x.d);
  if (when === 'was') return sorted.filter(d => d.act !== 'new').map(d => own(d, d.act, d.In));
  const out: PanelSlot[] = [];
  for (const d of sorted) {
    const line = d.line ? byId.get(d.line) : undefined;
    if (!line) {
      if (d.act !== 'off') out.push(own(d, d.act, d.to?.In ?? d.In));
      continue;
    }
    const b = breakerOf(p, line);
    if (b.change === 'off' || b.change === 'none') continue;
    out.push(own(d, b.change, b.change === 'keep' ? d.In : b.In, b.curve, b.kind, b.mod));
  }
  for (const l of p.lines) {
    if (devOf(p, l)) continue;
    const b = breakerOf(p, l);
    if (b.change === 'new') out.push({ key: 'l:' + l.id, line: l, no: lineNo(p, l.id), kind: b.kind, label: face(b.kind, b.In, b.curve), sub: b.kind === 'rcbo' ? '30 мА' : '', mod: b.mod, act: 'new', draft: false });
  }
  return out;
}

export interface SlotPair {
  key: string;
  was?: PanelSlot;
  now?: PanelSlot;
  mod: number;
  act: PanelSlot['act'];
}

export function slotPairs(p: Part): SlotPair[] {
  const was = panelSlots(p, 'was');
  const now = panelSlots(p, 'now');
  const pair = (key: string): SlotPair => {
    const a = was.find(s => s.key === key);
    const b = now.find(s => s.key === key);
    const act = !b ? 'off' : !a ? 'new' : b.act;
    return { key, ...(a ? { was: a } : {}), ...(b ? { now: b } : {}), mod: Math.max(a?.mod ?? 0, b?.mod ?? 0), act };
  };
  return [...new Set([...was, ...now].map(s => s.key))].map(pair);
}
