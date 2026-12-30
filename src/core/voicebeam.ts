export interface VoiceNets {
  sound: (x: Float32Array, frames: number) => Promise<{ data: Float32Array; steps: number; size: number }>;
  past: (last: number[]) => Promise<Float32Array>;
  next: (sound: Float32Array, past: Float32Array[]) => Promise<Float32Array>;
}

export interface Heard { ids: number[]; at: number[] }
export interface Signs { text: string[]; score: number[] }
export interface Hint { kids: Map<number, Hint>; fail: Hint | null; sum: number; end: number }

const WORD = '▁';
const BLANK = 0;
const UNKNOWN = 2;
const PATHS = 4;
const PAUSE = 25;

export function readSigns(vocab: string): Signs {
  const rows = vocab.split('\n').filter(Boolean).map(r => r.split('\t'));
  return { text: rows.map(r => r[0]), score: rows.map(r => Number(r[1]) || 0) };
}

export function signsOf(word: string, signs: Signs): number[] | null {
  const at = new Map(signs.text.map((t, i) => [t, i]));
  const s = WORD + word;
  const best: ({ score: number; from: number; id: number } | null)[] = [{ score: 0, from: 0, id: -1 }];
  for (let end = 1; end <= s.length; end++) {
    best[end] = null;
    for (let from = 0; from < end; from++) {
      const was = best[from];
      const id = at.get(s.slice(from, end));
      if (!was || id === undefined || id <= UNKNOWN) continue;
      const score = was.score + signs.score[id];
      if (!best[end] || score > (best[end]?.score ?? 0)) best[end] = { score, from, id };
    }
  }
  const out: number[] = [];
  for (let end = s.length; end > 0;) {
    const b = best[end];
    if (!b) return null;
    out.unshift(b.id);
    end = b.from;
  }
  return out;
}

export function hintsOf(phrases: readonly string[], signs: Signs, boost: number): Hint {
  const root: Hint = { kids: new Map(), fail: null, sum: 0, end: 0 };
  for (const p of phrases) {
    const ids = p.split(' ').map(w => signsOf(w, signs));
    if (ids.some(x => !x)) continue;
    let at = root;
    for (const id of ids.flatMap(x => x ?? [])) {
      let kid = at.kids.get(id);
      if (!kid) at.kids.set(id, kid = { kids: new Map(), fail: root, sum: at.sum + boost, end: 0 });
      at = kid;
    }
    at.end = at.sum;
  }
  const line = [...root.kids.values()];
  for (let i = 0; i < line.length; i++) {
    for (const [id, kid] of line[i].kids) {
      let f = line[i].fail;
      while (f && !f.kids.has(id)) f = f.fail;
      kid.fail = f?.kids.get(id) ?? root;
      kid.end += kid.fail.end;
      line.push(kid);
    }
  }
  return root;
}

export function stepHint(at: Hint, id: number): { score: number; at: Hint } {
  let from: Hint | null = at;
  while (from && !from.kids.has(id)) from = from.fail;
  let root = at;
  while (root.fail) root = root.fail;
  const to = from?.kids.get(id) ?? root;
  return { score: to.sum - at.sum + to.end, at: to };
}

interface Path { ids: number[]; at: number[]; score: number; hint: Hint }

const addLog = (a: number, b: number): number => {
  const top = Math.max(a, b);
  return top + Math.log1p(Math.exp(Math.min(a, b) - top));
};

export async function hear(nets: VoiceNets, x: { data: Float32Array; frames: number }, hints: Hint): Promise<Heard> {
  const { data, steps, size } = await nets.sound(x.data, x.frames);
  const seen = new Map<string, Float32Array>();
  const pastOf = async (ids: number[]): Promise<Float32Array> => {
    const last = [BLANK, BLANK, ...ids].slice(-2);
    const key = last.join();
    const got = seen.get(key) ?? await nets.past(last);
    seen.set(key, got);
    return got;
  };
  let paths: Path[] = [{ ids: [], at: [], score: 0, hint: hints }];
  for (let t = 0; t < steps; t++) {
    const past: Float32Array[] = [];
    for (const p of paths) past.push(await pastOf(p.ids));
    const y = await nets.next(data.subarray(t * size, (t + 1) * size), past);
    const n = y.length / paths.length;
    const top: { path: number; id: number; score: number }[] = [];
    paths.forEach((p, i) => {
      let max = -Infinity;
      for (let k = 0; k < n; k++) max = Math.max(max, y[i * n + k]);
      let sum = 0;
      for (let k = 0; k < n; k++) sum += Math.exp(y[i * n + k] - max);
      const base = p.score - max - Math.log(sum);
      for (let k = 0; k < n; k++) {
        const score = base + y[i * n + k];
        if (top.length === PATHS && score <= top[PATHS - 1].score) continue;
        let j = top.length;
        while (j > 0 && top[j - 1].score < score) j--;
        top.splice(j, 0, { path: i, id: k, score });
        if (top.length > PATHS) top.pop();
      }
    });
    const next = new Map<string, Path>();
    for (const c of top) {
      const from = paths[c.path];
      const quiet = c.id === BLANK || c.id === UNKNOWN;
      const step = quiet ? null : stepHint(from.hint, c.id);
      const p: Path = step ? { ids: [...from.ids, c.id], at: [...from.at, t], score: c.score + step.score, hint: step.at } : { ids: from.ids, at: from.at, score: c.score, hint: from.hint };
      const key = p.ids.join();
      const same = next.get(key);
      next.set(key, same ? { ...same, score: addLog(same.score, p.score) } : p);
    }
    paths = [...next.values()];
  }
  const rank = (p: Path): number => (p.score - p.hint.sum) / Math.max(1, p.ids.length);
  const { ids, at } = paths.reduce((a, b) => (rank(b) > rank(a) ? b : a));
  return { ids, at };
}

export const textOf = ({ ids, at }: Heard, signs: Signs): string => ids
  .map((id, i) => (i && at[i] - at[i - 1] >= PAUSE && signs.text[id].startsWith(WORD) ? ',' : '') + signs.text[id])
  .join('').split(WORD).join(' ').replace(/ +/g, ' ').trim();
