import type { SpecItem } from './types';
import type { Part, PartDev, PartLine, PartPoint } from './partdata';
import { PART_SECS } from './partdata';
import type { WorkKey, WorkPrices, WorkQty } from './labor';
import { WORK_KEYS, grandTotal, laborRows } from './labor';
import { ampOf, breakerOf, devOf, inputOf, lenOf, lineName, newResult, panelAfter, pointsOf } from './partcheck';
import { KIND_NAME, panelSlots } from './partpanel';
import type { PanelSlot } from './partpanel';
import { SIZES } from './norms';
import { vrRating } from './calc';
import { cableName, protFull, spdName } from './protection';
import { ductSize, tubeD } from './supplies';
import { estimate } from './spec';
import type { Extra } from './changes';
import { extrasTotal } from './changes';
import { fmtQty, fs, plural, plusTenth, round2 } from './format';

export const AL_CLIP = 'Клемма для соединения меди с алюминием';
const CLIPS = 3;
const BREAKER_MIN: Record<PartLine['type'], number> = { light: 1.5, socket: 2.5, power: 2.5 };

export interface PartRun {
  line: PartLine;
  m: number;
  sec: number;
  cores: 3 | 5;
  name: string;
  ext: boolean;
}

export const extPoints = (p: Part, l: PartLine): PartPoint[] => (l.act === 'keep' ? pointsOf(p, l).filter(q => (q.act === 'move' || q.act === 'new') && q.sure !== 'no') : []);

export function partRuns(p: Part): PartRun[] {
  const out: PartRun[] = [];
  for (const line of p.lines) {
    if (line.act === 'new' || line.act === 'swap') {
      const r = newResult(p, line);
      const m = lenOf(line);
      if (!r.empty && r.In && r.S && m) out.push({ line, m, sec: r.S, cores: r.three ? 5 : 3, name: cableName(r), ext: false });
      continue;
    }
    const m = extPoints(p, line).reduce((s, q) => s + (q.m ?? 0), 0);
    if (!m) continue;
    const three = !!line.three && p.net.supply === 3;
    const In = breakerOf(p, line).In ?? 0;
    const own = line.sure !== 'no' && line.cable.metal === 'cu' ? line.cable.sec ?? 0 : 0;
    const sec = PART_SECS.cu.find(s => s >= Math.max(own, BREAKER_MIN[line.type]) && (ampOf('cu', s, three) ?? 0) >= In) ?? 16;
    const cores = three ? 5 : 3;
    out.push({ line, m, sec, cores, name: 'ВВГнг(А)-LS ' + cores + '×' + fs(sec), ext: true });
  }
  return out;
}

const MCB_POLES = ['', ' 1P', ' 2P', ' 3P', ' 4P'];

const oldName = (d: PartDev): string => {
  const rcbo = d.kind === 'rcbo';
  const poles = rcbo ? (d.mod === 2 ? ' 1P+N' : '') : MCB_POLES[d.mod] ?? '';
  const rate = d.In === undefined ? ', номинал неизвестен' : ' ' + (d.curve ? d.curve + d.In : d.In + ' А');
  return (rcbo ? 'Дифавтомат' : 'Автомат') + poles + rate + (rcbo && d.ma ? ' ' + d.ma + ' мА' : '');
};

export function slotName(p: Part, s: PanelSlot): string {
  if (s.dev && (s.dev.kind === 'mcb' || s.dev.kind === 'rcbo') && (s.act === 'off' || s.line?.act === 'off')) return oldName(s.dev);
  if (s.label === '?' && s.kind !== 'other') return KIND_NAME[s.kind] + (s.line && s.line.act !== 'keep' ? ', номинал не подобран' : ', номинал неизвестен');
  const In = s.label.replace(/^\D+/, '');
  if (s.kind === 'in') return 'Вводной автомат ' + (p.net.supply === 3 ? '4P' : '2P') + ' C' + In;
  if (s.kind === 'vr') {
    const v = vrRating(inputOf(p) ?? 0);
    return 'Реле контроля напряжения ' + (v ? v + ' А' : 'с управлением контактором');
  }
  if (s.kind === 'spd') return spdName({ house: false, supply: p.net.supply });
  if (s.kind === 'rcd') return 'УЗО ' + (p.net.supply === 3 && s.mod > 2 ? '4P' : '2P') + ' ' + In + ' А ' + (s.dev?.ma ?? 30) + ' мА';
  if (s.kind === 'other' || !s.line) return s.dev?.name?.trim() || (s.kind === 'rcbo' ? 'Дифавтомат 1P+N C' + In + ' 30 мА' : s.kind === 'mcb' ? 'Автомат 1P C' + In : 'Другой аппарат');
  const r = newResult(p, s.line);
  const b = breakerOf(p, s.line);
  return protFull({ ...r, In: b.In ?? null, curve: b.curve ?? 'C', rcbo: s.kind === 'rcbo', arc: false, ma: r.ma || 30, three: !!s.line.three && p.net.supply === 3 });
}

const fresh = (p: Part): PanelSlot[] => panelSlots(p, 'now').filter(s => (s.act === 'new' || s.act === 'swap') && s.label !== '?');

const boxCount = (p: Part): [number, number] => {
  const n = panelAfter(p).box ?? 0;
  const max = SIZES[SIZES.length - 1];
  return n <= max ? [n, 1] : [max, Math.ceil(n / max)];
};

export function partSpec(p: Part): SpecItem[] {
  const out: SpecItem[] = [];
  const by = new Map<string, { n: number; unit: string; where: string[] }>();
  const put = (name: string, n: number, unit: string, where: string): void => {
    const x = by.get(name) ?? { n: 0, unit, where: [] };
    x.n += n;
    if (where && !x.where.includes(where)) x.where.push(where);
    by.set(name, x);
  };
  if (p.panel.swap) {
    const [size, n] = boxCount(p);
    if (size) put('Щиток на ' + size + ' ' + plural(size, ['модуль', 'модуля', 'модулей']), n, 'шт', '');
  }
  fresh(p).forEach(s => put(slotName(p, s), s.kind === 'vr' && p.net.supply === 3 ? 3 : 1, 'шт', s.line ? lineName(s.line) : ''));
  if (p.panel.swap) {
    put('Шина N (нулевая)', 1, 'шт', '');
    put('Шина PE (заземления)', 1, 'шт', '');
  }
  const flush = (note = ''): void => {
    by.forEach((x, name) => {
      const n = x.unit === 'м' ? plusTenth(x.n) : x.n;
      out.push({ name, n, unit: x.unit, qty: fmtQty(n) + ' ' + x.unit, note: [x.where.join(', '), note].filter(Boolean).join('; ') });
    });
    by.clear();
  };
  flush();
  const runs = partRuns(p);
  runs.forEach(r => put(r.name, r.m, 'м', lineName(r.line)));
  flush('запас 10 %');
  runs.forEach(r => put(p.net.method === 'open' ? 'Короб пластиковый ' + ductSize(r.cores, r.sec) + ' мм' : 'Труба гофрированная ПВХ ' + tubeD(r.cores, r.sec) + ' мм', r.m, 'м', ''));
  flush('запас 10 %');
  runs.filter(r => r.ext && r.line.sure !== 'no' && r.line.cable.metal === 'al').forEach(r => put(AL_CLIP, CLIPS * Math.max(1, extPoints(p, r.line).length), 'шт', lineName(r.line)));
  flush();
  return out;
}

const WORK_OF = { s: 'socket', w: 'switch', l: 'light', o: 'power' } as const;

export function partWorks(p: Part): Record<WorkKey, number> {
  const out = Object.fromEntries(WORK_KEYS.map(k => [k, 0])) as Record<WorkKey, number>;
  for (const q of p.points) {
    if (q.sure === 'no') continue;
    if (q.act === 'off' || q.act === 'swap' || q.act === 'move') out.demolish += q.n;
    if (q.act === 'new' || q.act === 'swap' || q.act === 'move') out[WORK_OF[q.k]] += q.n;
  }
  out.module = fresh(p).reduce((s, x) => s + x.mod, 0);
  out.panel = p.panel.swap ? boxCount(p)[1] : 0;
  out.cable = partRuns(p).reduce((s, r) => s + Math.ceil(r.m), 0);
  out.chase = p.net.method === 'wall' ? out.cable : 0;
  return out;
}

export function partMiss(p: Part): string[] {
  const out: string[] = [];
  for (const l of p.lines) {
    if (l.act === 'new' || l.act === 'swap') {
      if (newResult(p, l).empty) out.push(lineName(l) + ': приборы');
      if (!lenOf(l)) out.push(lineName(l) + ': длина');
    } else if (extPoints(p, l).some(q => q.m === undefined)) out.push(lineName(l) + ': метры кабеля до новых точек');
  }
  if (panelSlots(p, 'now').some(s => (s.act === 'new' || s.act === 'swap') && s.label === '?' && (!s.line || devOf(p, s.line)?.act !== 'keep' || s.line.act === 'keep' || !newResult(p, s.line).empty))) out.push('Щиток: номинал нового аппарата');
  const drafts = p.points.filter(q => q.sure === 'no').reduce((s, q) => s + q.n, 0);
  if (drafts) out.push('Точки без подтверждения: ' + drafts);
  return out;
}

export function partTotal(p: Part, qty: WorkQty | undefined, prices: Record<string, number>, labor: WorkPrices, extras?: readonly Extra[]) {
  const mat = estimate(partSpec(p), prices);
  const work = laborRows(partWorks(p), p.net.walls, qty, labor);
  const extra = extrasTotal(extras);
  const works = round2(work.total + extra);
  return { mat, work, extra, materials: mat.total, works, total: grandTotal(mat.total, works), miss: partMiss(p) };
}
