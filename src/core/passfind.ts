import type { Calc } from './types';
import { ROWLEN } from './norms';
import { layout } from './calc';
import { protName } from './protection';
import { allCalcs, panelNo } from './boards';
import { groupNo } from './format';

export interface PassHit {
  lid: string;
  no: string;
  name: string;
  room: string;
  prot: string;
  apps: string[];
  rcd: string;
}

export interface MapCell {
  at: number;
  lid?: string;
  label: string;
  mod: number;
  kind: string;
  lids?: string[];
}

const norm = (s: string): string => s.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

export function findGroups(a: Calc, query: string): PassHit[] {
  const q = norm(query);
  if (!q) return [];
  const words = q.split(' ');
  const num = /^(?:г|гр|группа)?\s*0*(\d{1,3})$/.exec(q);
  const code = /^(.+?)\s+(?:г|гр|группа)?\s*0*(\d{1,3})$/.exec(q);
  const out: PassHit[] = [];
  allCalcs(a).forEach(q0 => q0.rows.forEach((x, i) => {
    const r = x.r;
    if (r.empty || !r.In) return;
    const apps = x.l.apps.map(ap => ap.name.trim()).filter(Boolean);
    const room = (x.l.zone ?? '').trim();
    const hay = norm([x.l.name, room, ...apps].join(' '));
    const hit = num ? Number(num[1]) === i + 1 : code && code[1] === norm(panelNo(q0, '')) ? Number(code[2]) === i + 1 : words.every(w => hay.includes(w));
    if (!hit) return;
    out.push({
      lid: x.l.id,
      no: panelNo(q0, groupNo(i)),
      name: x.l.name.trim() || 'Без названия',
      room,
      prot: protName(r),
      apps: apps.filter(n => !num && words.some(w => norm(n).includes(w))).slice(0, 4),
      rcd: r.rcd && !r.rcbo && r.zone ? 'УЗО «' + r.zone + '»' : ''
    });
  }));
  return out;
}

export const passId = (no: string): string => 'pp-g-' + no.replace(/Г?0*(\d+)$/, '$1').replace(/\s+/g, '-');

export function panelMap(a: Calc): MapCell[][] {
  const slots = layout(a.devs, ROWLEN[a.size]);
  const rows: MapCell[][] = [];
  a.devs.forEach((d, i) => {
    const row = slots[i].row;
    while (rows.length <= row) rows.push([]);
    const g = d.lid ? a.rows.findIndex(x => x.l.id === d.lid) : -1;
    rows[row].push({
      at: i,
      ...(d.lid ? { lid: d.lid } : {}),
      label: g >= 0 ? groupNo(g) : d.kind === 'in' ? 'Ввод' : d.kind === 'uzo' ? 'УЗО' : d.kind === 'spd' ? 'УЗИП' : d.kind === 'vr' ? 'Реле' : d.label,
      mod: d.mod,
      kind: d.kind,
      ...(d.kind === 'uzo' ? { lids: a.devs.flatMap(x => (x.kind === 'mcb' && x.lid && x.zone === d.zone ? [x.lid] : [])) } : {})
    });
  });
  return rows;
}
