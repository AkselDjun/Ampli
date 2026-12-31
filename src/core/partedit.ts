import type { Content, Line, LineType } from './types';
import { PRESETS } from './norms';
import { fs } from './format';
import { nid } from './ids';
import { isWetRoom } from './wet';
import type { Part, PartAct, PartApp, PartCable, PartDev, PartLine, PartPoint, PartPointKind, PartScen, Sure } from './partdata';
import { DEV_MODS, PART_MAX, PART_SECS, newPart } from './partdata';
import { asLine, breakerOf, lineName, partCfg } from './partcheck';

export interface Scenario {
  id: PartScen;
  title: string;
  hint: string;
  ask?: 'room' | 'load';
}

export const SCENARIOS: readonly Scenario[] = [
  { id: 'room', title: 'Кухня или комната', hint: 'Переделать одно помещение, остальное оставить', ask: 'room' },
  { id: 'add', title: 'Линия или розетки', hint: 'Добавить точки от старой линии или от щитка', ask: 'room' },
  { id: 'power', title: 'Мощный прибор', hint: 'Своя линия под плиту, водонагреватель, кондиционер', ask: 'load' },
  { id: 'panel', title: 'Замена щитка', hint: 'Новый щиток на старую проводку' },
  { id: 'move', title: 'Перенос точек', hint: 'Розетки и выключатели на другое место', ask: 'room' },
  { id: 'fault', title: 'Неисправность', hint: 'Найти причину, устранить, проверить остальное' },
  { id: 'finish', title: 'Доделать за другим', hint: 'Проверить чужую работу и закончить', ask: 'room' }
];

export const PART_ROOMS: readonly string[] = ['Кухня', 'Комната', 'Ванная', 'Санузел', 'Коридор', 'Балкон'];
export const PART_LOADS: readonly string[] = ['Варочная панель', 'Духовой шкаф', 'Электроплита', 'Водонагреватель', 'Стиральная машина', 'Посудомоечная машина', 'Кондиционер', 'Тёплый пол', 'Зарядка электромобиля'];
export const NO_ROOM = 'Без помещения';

const wattsOf = (name: string): number => PRESETS.find(x => x[0] === name)?.[1] ?? 0;
export const appOf = (name: string, was = false): PartApp => ({ name, w: wattsOf(name), n: 1, ...(was ? { was: true as const } : {}) });

const clean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as T;
const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

export const roomNames = (p: Part): string[] => {
  const out: string[] = [];
  for (const n of [...p.rooms.map(r => r.name), ...p.lines.map(l => l.zone), ...p.points.map(q => q.zone)]) if (n.trim() && !out.some(x => same(x, n))) out.push(n.trim());
  return out;
};

export const roomLines = (p: Part, zone: string): PartLine[] => p.lines.filter(l => same(l.zone, zone));
export const roomPoints = (p: Part, zone: string): PartPoint[] => p.points.filter(q => same(q.zone, zone));
export const draftPoints = (p: Part, zone?: string): PartPoint[] => p.points.filter(q => q.sure === 'no' && (zone === undefined || same(q.zone, zone)));

export function addRoom(p: Part, name: string, on = false): Part {
  const t = name.trim().slice(0, PART_MAX.name);
  if (!t || p.rooms.length >= PART_MAX.rooms || p.rooms.some(r => same(r.name, t))) return p;
  return { ...p, rooms: [...p.rooms, { id: nid(), name: t, ...(on ? { on: true as const } : {}) }] };
}

export interface NewLine {
  name: string;
  type: LineType;
  zone: string;
  act: PartLine['act'];
  apps?: PartApp[];
}

export function addLine(p: Part, l: NewLine): Part {
  if (p.lines.length >= PART_MAX.lines) return p;
  const next: PartLine = { id: nid(), name: l.name.slice(0, PART_MAX.name), type: l.type, zone: l.zone, sure: 'no', act: l.act, cable: {}, apps: l.apps ?? [], ...(isWetRoom(l.zone) ? { wet: true as const } : {}) };
  return { ...p, lines: [...p.lines, next] };
}

export interface NewPoint {
  zone: string;
  k: PartPointKind;
  act?: PartAct;
  sure?: Sure;
  n?: number;
  name?: string;
  line?: string;
  photo?: string;
  x?: number;
  y?: number;
}

export function addPoint(p: Part, q: NewPoint): Part {
  if (p.points.length >= PART_MAX.points) return p;
  return { ...p, points: [...p.points, clean<PartPoint>({ id: nid(), act: 'keep', sure: 'yes', n: 1, ...q })] };
}

export const patchPoint = (p: Part, id: string, v: Partial<PartPoint>): Part => ({ ...p, points: p.points.map(q => (q.id === id ? clean({ ...q, ...v }) : q)) });
export const delPoint = (p: Part, id: string): Part => ({ ...p, points: p.points.filter(q => q.id !== id) });

export const confirmPoints = (p: Part, zone?: string): Part => {
  const ids = new Set(draftPoints(p, zone).map(q => q.id));
  return ids.size ? { ...p, points: p.points.map(q => (ids.has(q.id) ? { ...q, sure: 'yes' as const } : q)) } : p;
};

export const lineFor = (p: Part, zone: string, k: PartPointKind, act: PartAct): string | undefined => {
  const type: LineType = k === 's' ? 'socket' : k === 'o' ? 'power' : 'light';
  const own = roomLines(p, zone).filter(l => l.type === type && l.act !== 'off');
  return (own.find(l => (act === 'new') === (l.act === 'new')) ?? own[0])?.id;
};

export function stepPoints(p: Part, zone: string, k: PartPointKind, act: PartAct, d: 1 | -1): Part {
  const mine = roomPoints(p, zone).filter(q => q.k === k && q.act === act && !q.photo);
  if (d > 0) {
    const at = mine.find(q => q.n < 20);
    return at ? patchPoint(p, at.id, { n: at.n + 1, sure: 'yes' }) : addPoint(p, { zone, k, act, line: lineFor(p, zone, k, act) });
  }
  const last = mine[mine.length - 1];
  if (!last) return p;
  return last.n > 1 ? patchPoint(p, last.id, { n: last.n - 1, sure: 'yes' }) : delPoint(p, last.id);
}

export type LinePatch = Partial<Omit<PartLine, 'id' | 'cable'>> & { cable?: PartCable };

export function patchLine(p: Part, id: string, v: LinePatch): Part {
  return {
    ...p,
    lines: p.lines.map(l => {
      if (l.id !== id) return l;
      const cable = clean({ ...l.cable, ...v.cable });
      if (cable.metal && cable.sec && !PART_SECS[cable.metal].includes(cable.sec)) delete cable.sec;
      const told = !!v.cable && (['metal', 'sec', 'pe', 'len'] as const).some(k => v.cable?.[k] !== undefined);
      const sure = v.sure ?? (told && l.sure === 'no' ? 'yes' : l.sure);
      const { name = l.name, zone = l.zone } = v;
      return { ...clean({ ...l, ...v, ...(v.act ? { auto: undefined } : {}), cable, sure }), name, zone };
    })
  };
}

export function delLine(p: Part, id: string): Part {
  return {
    ...p,
    lines: p.lines.filter(l => l.id !== id),
    points: p.points.filter(q => q.line !== id),
    devs: p.devs.map(d => {
      const lines = d.lines?.filter(x => x !== id);
      return d.line === id || d.lines?.includes(id) ? clean({ ...d, line: d.line === id ? undefined : d.line, lines: lines?.length ? lines : undefined }) : d;
    })
  };
}

export function addDev(p: Part, d: Pick<PartDev, 'kind'> & Partial<PartDev>): Part {
  if (p.devs.length >= PART_MAX.devs) return p;
  return { ...p, devs: [...p.devs, clean<PartDev>({ id: nid(), act: 'keep', sure: d.In === undefined ? 'no' : 'yes', mod: DEV_MODS[d.kind], ...d })] };
}

export const addBreaker = (p: Part, In: number | undefined): Part => addDev(p, { kind: 'mcb', In });

export function patchDev(p: Part, id: string, v: Partial<PartDev>): Part {
  return {
    ...p,
    devs: p.devs.map(d => {
      if (d.id !== id) return d;
      const told = 'In' in v && v.In !== undefined;
      const mod = v.mod ?? (v.kind && v.kind !== d.kind ? DEV_MODS[v.kind] : d.mod);
      return clean({ ...d, ...v, ...('act' in v || 'to' in v ? { auto: undefined } : {}), mod, sure: v.sure ?? ('In' in v ? (told ? (d.sure === 'maybe' ? 'maybe' : 'yes') : 'no') : d.sure) });
    })
  };
}

export const delDev = (p: Part, id: string): Part => ({ ...p, devs: p.devs.filter(d => d.id !== id) });

export const bindDev = (p: Part, id: string, line: string | undefined): Part => ({
  ...p,
  devs: p.devs.map(d => (d.id === id ? clean({ ...d, line }) : line && d.line === line ? clean({ ...d, line: undefined }) : d))
});

export const byHand = <T extends { auto?: true }>(x: T): T => {
  const next = { ...x };
  delete next.auto;
  return next;
};

export function setActs(p: Part, at: { lines?: readonly string[]; points?: readonly string[]; devs?: readonly string[] }, act: PartAct): Part {
  const fixed = act === 'move' ? null : act;
  return {
    ...p,
    lines: fixed && at.lines ? p.lines.map(l => (at.lines?.includes(l.id) ? byHand({ ...l, act: fixed }) : l)) : p.lines,
    points: at.points ? p.points.map(q => (at.points?.includes(q.id) ? { ...q, act } : q)) : p.points,
    devs: fixed && at.devs ? p.devs.map(d => (at.devs?.includes(d.id) ? byHand({ ...d, act: fixed }) : d)) : p.devs
  };
}

export type MassAct = 'swap' | 'off' | 'rest';

export interface MassPlan {
  next: Part;
  changes: string[];
  warns: string[];
}

export function massPlan(p: Part, zone: string, what: MassAct): MassPlan {
  const act = what === 'rest' ? 'keep' : what;
  const here = (z: string): boolean => (what === 'rest' ? !same(z, zone) : same(z, zone));
  const warns: string[] = [];
  const lines = p.lines.filter(l => {
    if (!here(l.zone) || l.act === 'new' || l.act === act) return false;
    if (what === 'rest') return true;
    const others = [...new Set(p.points.filter(q => q.line === l.id && q.act !== 'off' && !same(q.zone, zone)).map(q => q.zone.trim() || NO_ROOM))];
    if (others.length) warns.push('Линия «' + lineName(l) + '» питает и другие комнаты: ' + others.join(', ') + '. Её оставили.');
    return !others.length;
  }).map(l => l.id);
  const points = p.points.filter(q => here(q.zone) && q.act !== 'new' && q.act !== act);
  const n = points.reduce((s, q) => s + q.n, 0);
  const changes = [...(lines.length ? ['Линии: ' + lines.length] : []), ...(n ? ['Точки: ' + n] : [])];
  return { next: changes.length ? setActs(p, { lines, points: points.map(q => q.id) }, act) : p, changes, warns };
}

export interface PartStart {
  scen: PartScen;
  room?: string;
  load?: string;
}

const last = (p: Part): string => p.lines[p.lines.length - 1].id;

function withOld(p: Part, zone: string, sockets: number, act: PartAct = 'keep'): Part {
  let q = addLine(p, { name: 'Розетки', type: 'socket', zone, act: 'keep' });
  q = addPoint(q, { zone, k: 's', act, sure: 'no', n: sockets, line: last(q) });
  return q;
}

export function startPart({ scen, room = '', load = '' }: PartStart): Part {
  let p = addDev(newPart(scen), { kind: 'in' });
  const zone = room.trim();
  if (zone) p = addRoom(p, zone, true);
  if (scen === 'panel') return { ...p, panel: { ...p.panel, swap: true } };
  if (scen === 'fault') return p;
  if (scen === 'power') {
    const name = load || 'Новый прибор';
    p = addLine(p, { name, type: 'power', zone, act: 'new', apps: load ? [appOf(load)] : [] });
    return addPoint(p, { zone, k: 'o', act: 'new', name, line: last(p) });
  }
  if (scen === 'add') {
    p = withOld(p, zone, 1);
    return addPoint(p, { zone, k: 's', act: 'new', line: last(p) });
  }
  if (scen === 'move') return withOld(p, zone, 1, 'move');
  p = withOld(p, zone, same(zone, 'Кухня') ? 4 : 2);
  p = addLine(p, { name: 'Свет', type: 'light', zone, act: 'keep', apps: [appOf('Светильник', true)] });
  p = addPoint(p, { zone, k: 'l', sure: 'no', line: last(p) });
  return addPoint(p, { zone, k: 'w', sure: 'no', line: last(p) });
}

export const partTitle = ({ scen, room = '', load = '', address }: PartStart & { address: string }): string =>
  address.trim() || (scen === 'power' && load ? load : scen === 'room' && room.trim() ? room.trim() : SCENARIOS.find(s => s.id === scen)?.title ?? 'Частичные работы');

const METAL = { cu: 'медь', al: 'алюминий' } as const;

export function cableText(l: PartLine): string {
  const c = l.cable;
  return [
    [c.metal ? METAL[c.metal] : '', c.sec ? fs(c.sec) + ' мм²' : ''].filter(Boolean).join(' '),
    c.pe === 'no' ? 'без PE' : c.pe === 'yes' ? 'с PE' : c.pe === 'jumper' ? 'перемычка N и PE' : ''
  ].filter(Boolean).join(', ');
}

export function expandPart(p: Part, at = Date.now()): Content {
  const lines = p.lines.filter(l => l.act !== 'off').map((l): Line => {
    const own = asLine(p, l);
    if (l.act !== 'keep') return own;
    const b = breakerOf(p, l);
    const kept = b.change === 'keep' && b.In !== undefined;
    const known = cableText(l);
    const note = 'Старая линия: ' + (known || 'кабель неизвестен') + (l.sure === 'yes' ? ', осмотрена' : l.sure === 'maybe' ? ', со слов' : ', не осмотрена');
    return {
      ...own,
      ...(kept ? { prot: b.kind === 'rcbo' ? 'rcbo' as const : 'rcd' as const } : {}),
      len: l.cable.len ?? own.len,
      have: kept ? ['dev', 'cab'] : ['cab'],
      ...(kept ? { dev: { In: b.In, ...(b.dev?.curve ? { curve: b.dev.curve } : {}) } } : {}),
      notes: [{ id: nid(), t: note, at }]
    };
  });
  return { sample: false, cfg: partCfg(p), lines };
}
