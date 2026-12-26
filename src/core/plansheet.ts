const CELL = 12;
const RIM_SHARE = 0.35;
const DARKER = 0.8;
const EDGE = 3;
const JOINED = 8;

const at = (list: number[], share: number): number => list.sort((a, b) => a - b)[Math.floor((list.length - 1) * share)] ?? 0;

export function tableOf(gray: ArrayLike<number>, w: number, h: number): Uint8Array | null {
  const [cw, ch] = [Math.max(1, Math.floor(w / CELL)), Math.max(1, Math.floor(h / CELL))];
  const cell = (x: number, y: number): number => Math.min(ch - 1, Math.floor(y / CELL)) * cw + Math.min(cw - 1, Math.floor(x / CELL));
  const light = new Uint8Array(cw * ch);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = cell(x, y);
    if (gray[y * w + x] > light[c]) light[c] = gray[y * w + x];
  }
  const rim = [...light.keys()].filter(c => c % cw === 0 || c % cw === cw - 1 || c < cw || c >= cw * (ch - 1));
  const table = at(rim.map(c => light[c]), RIM_SHARE);
  const paper = at([...light], 0.75);
  if (table > paper * DARKER) return null;
  const mid = Math.sqrt(Math.max(1, table) * paper);
  const seen = new Uint8Array(cw * ch);
  const cells = rim.filter(c => light[c] < mid);
  for (const c of cells) seen[c] = 1;
  for (let c = cells.pop(); c !== undefined; c = cells.pop()) {
    const x = c % cw;
    for (const [d, ok] of [[c - 1, x > 0], [c + 1, x < cw - 1], [c - cw, c >= cw], [c + cw, c < cw * (ch - 1)]] as const) {
      if (!ok || seen[d] || light[d] >= mid) continue;
      seen[d] = 1;
      cells.push(d);
    }
  }
  const out = new Uint8Array(w * h);
  const near = (x: number, y: number): boolean => {
    for (const v of [y - CELL, y, y + CELL]) for (const u of [x - CELL, x, x + CELL]) if (u >= 0 && v >= 0 && u < w && v < h && seen[cell(u, v)]) return true;
    return false;
  };
  const own = new Uint8Array(w * h);
  const stack: number[] = [];
  const add = (x: number, y: number): void => {
    const i = y * w + x;
    if (x < 0 || y < 0 || x >= w || y >= h || own[i] || gray[i] >= mid || !near(x, y)) return;
    own[i] = 1;
    stack.push(i);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (seen[cell(x, y)]) add(x, y);
  for (let i = stack.pop(); i !== undefined; i = stack.pop()) {
    const [x, y] = [i % w, Math.floor(i / w)];
    for (const [u, v] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) add(u, v);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!own[y * w + x]) continue;
    for (let v = Math.max(0, y - EDGE); v <= Math.min(h - 1, y + EDGE); v++) out.fill(1, v * w + Math.max(0, x - EDGE), v * w + Math.min(w, x + EDGE + 1));
  }
  let joined = 0;
  for (let i = w; i < w * (h - 1); i++) if (!out[i] && gray[i] < mid && (out[i - 1] || out[i + 1] || out[i - w] || out[i + w])) joined++;
  return joined > JOINED ? null : out;
}
