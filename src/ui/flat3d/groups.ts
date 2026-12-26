import type { Calc, LineType } from '../../core/types';
import { boardName, numbered } from '../../core/boards';
import { protName } from '../../core/protection';

export interface GroupTag {
  no: string;
  name: string;
  type: LineType;
  dev: string;
}

export type Groups = Map<string, GroupTag>;

export const groupTags = (a: Calc): Groups =>
  new Map(numbered(a).map(({ x: { l, r }, no }) => [l.id, { no, name: l.feed ? 'Питание: ' + boardName(l) : l.name.trim() || 'Без названия', type: l.type, dev: r.In ? protName(r).replace(/^[АД](?=[а-я])/, c => c.toLowerCase()) : '' }]));
