export interface TagBox {
  l: number;
  t: number;
  r: number;
  b: number;
}

export interface TagSize {
  w: number;
  h: number;
}

const ICON = 11;
const ICON_DOWN = 3;
const ACROSS = [0.5, 0.35, 0.65, 0.2, 0.8];
const DOWN = 5;

export function tagSpot(room: TagBox, size: TagSize, icons: readonly (readonly [number, number])[]): [number, number] {
  const top: [number, number] = [(room.l + room.r) / 2, room.t];
  const free = Math.max(0, room.b - room.t - size.h);
  const cover = (a: number, b: number, c: number, d: number): number => Math.max(0, Math.min(b, d) - Math.max(a, c));
  const hits = (x: number, y: number): number => icons.reduce((s, [ix, iy]) =>
    s + cover(ix - ICON, ix + ICON, x - size.w / 2, x + size.w / 2) * cover(iy + ICON_DOWN - ICON, iy + ICON_DOWN + ICON, y, y + size.h), 0);
  let best = top;
  let least = hits(...top);
  for (let i = 0; i <= DOWN && least; i++) {
    for (const k of ACROSS) {
      const x = room.l + (room.r - room.l) * k;
      if (k !== 0.5 && (x - size.w / 2 < room.l || x + size.w / 2 > room.r)) continue;
      const y = room.t + (free * i) / DOWN;
      const n = hits(x, y);
      if (n < least) {
        least = n;
        best = [x, y];
      }
    }
  }
  return best;
}
