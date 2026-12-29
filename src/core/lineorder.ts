import { zoneOf } from './calc';
import type { Line } from './types';

const zk = (l: Line): string => zoneOf(l).toLowerCase();

export function reorder(lines: Line[], id: string, to: string): Line[] {
  const a = lines.findIndex(l => l.id === id);
  const b = lines.findIndex(l => l.id === to);
  if (a < 0 || b < 0 || a === b) return lines;
  const out = [...lines];
  if (zk(lines[a]) === zk(lines[b])) {
    const slots = lines.map((l, i) => (zk(l) === zk(lines[a]) ? i : -1)).filter(i => i >= 0);
    const peers = slots.map(i => lines[i]);
    const [m] = peers.splice(slots.indexOf(a), 1);
    peers.splice(slots.indexOf(b), 0, m);
    slots.forEach((i, k) => { out[i] = peers[k]; });
    return out;
  }
  const [m] = out.splice(a, 1);
  out.splice(b, 0, m);
  return out;
}
