import type { Line } from '../../core/types';
import type { Part, PartAct } from '../../core/partdata';
import type { PlanPoint } from '../../core/planpoints';
import type { MapMark, MapView } from '../../core/partmap';
import { TYPES } from '../../core/norms';
import type { PlanSkin } from '../floorplan/PlanCanvas';
import type { FlatBadge } from '../flat3d/FlatView';
import type { Groups } from '../flat3d/groups';
import { ACT } from './bits';
import { KIND } from './kinds';

export const signOf = (m: MapMark): string => (m.end === 'to' ? '+' : m.act === 'keep' ? '' : ACT[m.act].sign);

const PLACE: Partial<Record<PartAct, string>> = { keep: 'остаётся', swap: 'замена', off: 'демонтаж', new: 'новая точка' };
const POWER = { off: 'отключено', on: 'под напряжением', ask: 'линия неизвестна, проверьте напряжение' } as const;

export const markText = (m: MapMark, step = false): string => [
  m.end === 'to' ? 'перенос, новое место' : m.end === 'from' ? 'перенос, старое место' : PLACE[m.act],
  m.no ? 'линия ' + m.no : 'линия неизвестна',
  step && m.hot ? 'работа на этом шаге' : '',
  m.power ? POWER[m.power] : ''
].filter(Boolean).join(', ');

export const skinOf = (v: MapView, i: number, split: number, step = false): PlanSkin => ({
  marks: v.marks,
  wires: v.wires,
  moves: v.moves[i] ?? [],
  split,
  panel: v.panel,
  label: (m: MapMark, q: PlanPoint) => [q.t || KIND[q.k].one, markText(m, step)].join(', '),
  sign: m => (step ? (m.power === 'on' ? '!' : m.power === 'ask' ? '?' : m.hot ? signOf(m) : '') : signOf(m))
});

export const nosOf = (p: Part, lines: Line[]): Map<string, string> =>
  new Map(lines.map(l => { const i = p.lines.findIndex(q => q.id === l.id); return [l.id, i < 0 ? '' : String(i + 1).padStart(2, '0')]; }));

export const groupsOf = (nos: Map<string, string>, lines: Line[]): Groups =>
  new Map(lines.map(l => [l.id, { no: nos.get(l.id) ?? '', name: l.name.trim() || TYPES[l.type].label, type: l.type, dev: '' }]));

export const badgesOf = (v: MapView, step = false): Map<string, FlatBadge> =>
  new Map([...v.marks].map(([id, m]) => [id, { sign: skinSign(m, step), act: m.act, text: markText(m, step)[0].toUpperCase() + markText(m, step).slice(1), ...(m.hot ? { hot: true as const } : {}) }]));

const skinSign = (m: MapMark, step: boolean): string => (step && m.power === 'on' ? '!' : step && m.power === 'ask' ? '?' : signOf(m) || ACT.keep.sign);
