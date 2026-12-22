import type { Line, Photo } from '../core/types';
import type { State } from './reducer';

export interface Removed {
  project: string;
  line: Line;
  at: number;
  photos?: Photo[];
}

export function removedLine(s: State, id: string): Removed | null {
  const p = s.list.find(x => x.id === s.cur);
  const at = p ? p.lines.findIndex(l => l.id === id) : -1;
  if (!p || at < 0) return null;
  return { project: p.id, line: p.lines[at], at, ...(p.photos?.some(x => x.line === id) ? { photos: p.photos } : {}) };
}
