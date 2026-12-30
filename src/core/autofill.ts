import type { Line, LineType } from './types';
import { TYPES } from './norms';
import { pn } from './format';

const NAME_LEN = 60;

export const DEDICATED_RX = /водонагрев|бойлер|кот[её]л(?!ьн)|электроотоп|проточн|стиральн|сушильн|посудомо|духов|(?<![а-яё])варочн|индукц|электроплит|кондицион|т[её]плый пол|тепловой насос|каменк|скважин|электромобил|зарядн|wallbox/i;

export const isDedicated = (name: string): boolean => DEDICATED_RX.test(name);

const isDefaultName = (l: Line): boolean => {
  const n = l.name.trim();
  return n === '' || n === TYPES[l.type].label;
};

export function autoName(l: Line): Line {
  if (l.type === 'light' || !isDefaultName(l)) return l;
  const named = l.apps.filter(a => a.name.trim());
  if (named.length !== 1 || !isDedicated(named[0].name)) return l;
  return { ...l, name: named[0].name.trim().slice(0, NAME_LEN), type: 'power' };
}

export interface NewLineStart {
  zone?: string;
  len: number;
  wet?: boolean;
  out?: boolean;
}

export function newLineFrom(lines: Line[], sel: string | null, type: LineType, len: number): NewLineStart {
  const base = sel ? lines.find(l => l.id === sel) : undefined;
  const zone = (base?.zone ?? '').trim().slice(0, NAME_LEN);
  if (!base || !zone) return { len };
  const key = zone.toLowerCase();
  const peers = lines.filter(l => l.type === type && (l.zone ?? '').trim().toLowerCase() === key && pn(l.len, 0) > 0);
  const last = peers[peers.length - 1];
  return {
    zone,
    len: last ? pn(last.len, len) : len,
    ...(base.wet ? { wet: true } : {}),
    ...(base.out ? { out: true } : {})
  };
}
