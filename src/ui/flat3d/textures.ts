export interface Weave {
  size: number;
  map: Uint8Array;
  bump: Uint8Array;
}

export type Pattern = 'planks' | 'grain' | 'tiles' | 'stone' | 'marble' | 'cloth' | 'pile' | 'paint' | 'render';

type Height = (u: number, v: number) => [number, number, number?];

const hash = (x: number, y: number, s: number): number => {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
const wrap = (v: number, n: number): number => ((v % n) + n) % n;

const sheets = new Map<string, Float32Array>();

function sheet(nx: number, ny: number, s: number): Float32Array {
  const key = nx + ':' + ny + ':' + s;
  const known = sheets.get(key);
  if (known) return known;
  const made = new Float32Array(nx * ny);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) made[y * nx + x] = hash(x, y, s);
  sheets.set(key, made);
  return made;
}

function noise(u: number, v: number, nx: number, ny: number, s: number): number {
  const [x, y] = [u * nx, v * ny];
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - ix, y - iy];
  const [sx, sy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const net = sheet(nx, ny, s);
  const [x0, x1] = [wrap(ix, nx), wrap(ix + 1, nx)];
  const [y0, y1] = [wrap(iy, ny) * nx, wrap(iy + 1, ny) * nx];
  const top = net[y0 + x0] + (net[y0 + x1] - net[y0 + x0]) * sx;
  const low = net[y1 + x0] + (net[y1 + x1] - net[y1 + x0]) * sx;
  return top + (low - top) * sy;
}

const cloud = (u: number, v: number, nx: number, ny: number, s: number, n = 3): number => {
  let [sum, k, all] = [0, 1, 0];
  for (let i = 0; i < n; i++) {
    sum += noise(u, v, nx << i, ny << i, s + i) * k;
    all += k;
    k /= 2;
  }
  return sum / all;
};

const ROWS = 16;
const PER_ROW = 2;
const edge = (d: number, w: number): number => Math.min(1, Math.max(0, d / w));

const wood = (u: number, v: number, s: number, fine: number): number => {
  const bend = cloud(u, v, 3, 12, s, 2) * 0.05;
  const lines = noise(u, v + bend, 5, fine, s + 7);
  return 0.55 * lines + 0.45 * cloud(u, v + bend, 2, fine >> 2, s + 3, 2);
};

const grid = (u: number, v: number, n: number, gap: number): { d: number; x: number; y: number } => {
  const [x, y] = [u * n, v * n];
  const [fx, fy] = [x - Math.floor(x), y - Math.floor(y)];
  return { d: edge(Math.min(fx, 1 - fx, fy, 1 - fy) - gap / 2, gap / 2), x: Math.floor(x), y: Math.floor(y) };
};

const DRAW: Record<Pattern, Height> = {
  planks: (u, v) => {
    const row = Math.floor(v * ROWS);
    const x = u * PER_ROW + hash(row, 3, 1);
    const plank = wrap(Math.floor(x), PER_ROW) + row * 7;
    const [fx, fy] = [x - Math.floor(x), v * ROWS - row];
    const seam = Math.min(edge(Math.min(fy, 1 - fy), 0.02), edge(Math.min(fx, 1 - fx), 0.0025));
    const g = wood(u, v, plank % 5, 192);
    return [(0.78 + hash(plank, 1, 2) * 0.15 + (g - 0.5) * 0.2) * (0.5 + seam * 0.5), seam * 0.8 + g * 0.12, hash(plank, 9, 4) - 0.5];
  },
  grain: (u, v) => {
    const g = wood(u, v, 2, 96);
    return [0.86 + (g - 0.5) * 0.26, g * 0.1];
  },
  tiles: (u, v) => {
    const { d, x, y } = grid(u, v, 4, 0.012);
    return [(0.93 + hash(x, y, 3) * 0.05 + (cloud(u, v, 8, 8, 2) - 0.5) * 0.04) * (0.72 + d * 0.28), d];
  },
  stone: (u, v) => {
    const { d, x, y } = grid(u, v, 4, 0.012);
    const c = cloud(u + hash(x, y, 1), v, 12, 12, 5, 4);
    return [(0.72 + c * 0.4) * (0.7 + d * 0.3), d * 0.9 + c * 0.1];
  },
  marble: (u, v) => {
    const { d, x, y } = grid(u, v, 2, 0.006);
    const s = x * 3 + y * 5;
    const bend = cloud(u, v, 4, 4, s, 4);
    const vein = Math.abs(noise(u + bend * 0.4, v + bend * 0.3, 4, 4, s + 9) - 0.5) * 2;
    return [(0.8 + Math.min(1, vein * 5) * 0.16 + bend * 0.05) * (0.8 + d * 0.2), d];
  },
  cloth: (u, v) => {
    const t = 0.5 + 0.25 * Math.sin(u * 128 * Math.PI * 2) + 0.25 * Math.sin(v * 128 * Math.PI * 2);
    return [0.84 + t * 0.1 + (cloud(u, v, 24, 24, 4) - 0.5) * 0.1, t * 0.5];
  },
  pile: (u, v) => {
    const t = noise(u, v, 160, 160, 3);
    return [0.72 + t * 0.2 + (cloud(u, v, 5, 5, 8) - 0.5) * 0.14, t * 0.8];
  },
  paint: (u, v) => {
    const t = cloud(u, v, 48, 48, 6, 3);
    return [0.965 + (cloud(u, v, 3, 3, 1) - 0.5) * 0.03, t * 0.12];
  },
  render: (u, v) => {
    const t = cloud(u, v, 64, 64, 6, 2);
    return [0.86 + t * 0.12, t * 0.5];
  }
};

const LIFT: Record<Pattern, number> = { planks: 1.6, grain: 1, tiles: 1.6, stone: 1.4, marble: 0.8, cloth: 1.2, pile: 2, paint: 1, render: 1.4 };
export const SPAN: Record<Pattern, number> = { planks: 2.56, grain: 1.2, tiles: 1.2, stone: 2.4, marble: 1.2, cloth: 0.5, pile: 0.8, paint: 2, render: 2 };

export function weave(kind: Pattern, size: number): Weave {
  const map = new Uint8Array(size * size * 4);
  const bump = new Uint8Array(size * size * 4);
  const high = new Float32Array(size * size);
  const draw = DRAW[kind];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const [tone, h, warm = 0] = draw(x / size, y / size);
      high[i] = h;
      const t = Math.min(1, Math.max(0, tone)) * 255;
      map[i * 4] = Math.min(255, t * (1 + warm * 0.05));
      map[i * 4 + 1] = t;
      map[i * 4 + 2] = Math.min(255, t * (1 - warm * 0.07));
      map[i * 4 + 3] = 255;
    }
  }
  sheets.clear();
  const lift = LIFT[kind];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (high[y * size + ((x + size - 1) % size)] - high[y * size + ((x + 1) % size)]) * lift;
      const dy = (high[((y + size - 1) % size) * size + x] - high[((y + 1) % size) * size + x]) * lift;
      const len = Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * size + x) * 4;
      bump[i] = (dx / len) * 127 + 128;
      bump[i + 1] = (dy / len) * 127 + 128;
      bump[i + 2] = (1 / len) * 127 + 128;
      bump[i + 3] = 255;
    }
  }
  return { size, map, bump };
}
